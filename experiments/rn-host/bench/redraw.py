#!/usr/bin/env python3
"""What one colour change costs rn-blood on screens of 100, 1,000 and 10,000 items. Standard library
only.

usage: experiments/rn-host/bench/redraw.py [--runs N] [--out FILE] [--shots DIR] [--lib FILE]

Each run shows bench/Grid.tsx in a private headless sway at 1600x1000, where all items are on
screen, and lets it change one item's colour 61 times. bench/probe.c, preloaded, writes what each
presented frame took. Needs build.sh to have run. Run it through harness/stress/isolate.py's bus
(the script does that itself).
"""
import argparse
import json
import os
import statistics
import subprocess
import sys
import tempfile
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(ROOT / "harness/stress"))

import isolate  # noqa: E402

CACHE = Path(os.environ.get("NATIVE_EVAL_CACHE", Path.home() / ".cache/native-eval"))
HOST = CACHE / "rn-host"
SIZE = "1600x1000"
CHANGES = 61


def part(name):
    return subprocess.check_output([str(HERE.parent / "lib.sh"), name], text=True).strip()


def build_probe():
    out = HOST / "probe.so"
    subprocess.run(["clang", "-O2", "-Wall", "-shared", "-fPIC",
                    f"-I{CACHE}/wgpu-native/include", str(HERE / "probe.c"), "-o", str(out),
                    "-ldl"], check=True)
    return out


def run_once(probe, library, items, kind, shot):
    bundle = HOST / "bundles" / f"grid-{items}-{kind}.hbc"
    with tempfile.TemporaryDirectory(prefix="redraw.", dir=os.environ["XDG_RUNTIME_DIR"]) as run:
        config, trace = Path(run, "sway.conf"), Path(run, "trace.jsonl")
        config.write_text(f"output HEADLESS-1 resolution {SIZE} scale 1\ndefault_border none\n")
        env = {**os.environ, "XDG_RUNTIME_DIR": run}
        log = open(Path(run, "log"), "w+")
        sway = subprocess.Popen(
            ["sway", "-c", str(config)], stdout=log, stderr=log,
            env={**env, "WLR_BACKENDS": "headless", "WLR_LIBINPUT_NO_DEVICES": "1",
                 "WLR_RENDERER": os.environ.get("WLR_RENDERER", "vulkan")})
        app = None
        try:
            for _ in range(100):
                if Path(run, "wayland-1").exists():
                    break
                time.sleep(0.1)
            env["WAYLAND_DISPLAY"] = "wayland-1"
            app = subprocess.Popen(
                [part("host"), library, str(bundle), "--size", SIZE], stdout=log, stderr=log,
                env={**env, "RNHOST_FONTS": str(HOST / "fonts"), "RNHOST_PROBE": str(trace),
                     "LD_PRELOAD": str(probe)})
            # Done when changes have arrived and no frame followed for 2 s.
            seen, quiet, start = 0, time.monotonic(), time.monotonic()
            deadline = start + 600
            while time.monotonic() < deadline:
                time.sleep(0.5)
                size = trace.stat().st_size if trace.exists() else 0
                if size != seen:
                    seen, quiet = size, time.monotonic()
                elif time.monotonic() - quiet > 5 and seen:
                    break
                if not seen and time.monotonic() - start > 60:
                    raise RuntimeError("no frame was traced")
                if app.poll() is not None:
                    log.seek(0)
                    tail = log.read()[-2000:]
                    raise RuntimeError(f"the app exited with {app.returncode}: {tail}")
            if shot:
                subprocess.run(["grim", "-t", "ppm", str(shot)], env=env, check=True)
            return [json.loads(line) for line in trace.read_text().splitlines()]
        finally:
            for process in (app, sway):
                if process:
                    process.kill()
                    process.wait()


def per_change(frames):
    """Medians over the changes: the last frames with ops, after those of the mount."""
    at = [i for i, f in enumerate(frames) if f["ops"]]
    if len(at) <= CHANGES:
        raise RuntimeError(f"{len(at)} frames with ops, expected more than {CHANGES}")
    at = at[-CHANGES:]
    rows = []
    for i in at:
        f, before = frames[i], frames[i - 1]
        rows.append({
            "ops": f["ops"], "visited": f["visited"], "paragraphs_laid_out": f["layouts"],
            "text_measures": f["measures"], "hb_shapes": f["shapes"], "marks_painted": f["paints"],
            "apply_ms": f["apply_ns"] / 1e6, "draw_callback_ms": f["draw_ns"] / 1e6,
            "host_ms": f["host_ns"] / 1e6,
            "library_ms": (f["thread_ns"] - f["applied_thread_ns"]) / 1e6,
            "draw_thread_ms": (f["thread_ns"] - before["thread_ns"]) / 1e6,
            "process_ms": (f["process_ns"] - before["process_ns"]) / 1e6,
            "latency_ms": (f["at"] - f["applied_at"]) / 1e6,
            "upload_bytes": f["copy_bytes"] + f["write_bytes"] + f["texture_bytes"],
        })
    result = {key: statistics.median(row[key] for row in rows) for key in rows[0]}
    result["presents_per_change"] = (at[-1] - at[0] + 1) / len(at)
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--runs", type=int, default=3)
    parser.add_argument("--out", type=Path)
    parser.add_argument("--shots", type=Path)
    parser.add_argument("--lib", help="a librn_blood.so to measure instead of the built one")
    parser.add_argument("--items", type=int, nargs="+", default=[100, 1000, 10000])
    parser.add_argument("--kinds", nargs="+", default=["box", "text"])
    args = parser.parse_args()
    library = args.lib or part("blood")
    probe = build_probe()
    if args.shots:
        args.shots.mkdir(parents=True, exist_ok=True)
    cases = [(items, kind) for kind in args.kinds for items in args.items]
    for items, kind in cases:
        subprocess.run([str(HERE.parent / "bundle.sh"), f"grid-{items}-{kind}"], check=True,
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    results = {}
    for run in range(args.runs):
        for items, kind in cases:
            shot = args.shots / f"grid-{items}-{kind}.ppm" if args.shots and run == 0 else None
            frames = run_once(probe, library, items, kind, shot)
            row = per_change(frames)
            row["load"] = os.getloadavg()[0]
            results.setdefault(f"{kind}-{items}", []).append(row)
            print(run, items, kind, json.dumps(row), flush=True)
            if args.out:
                args.out.write_text(json.dumps(results, indent=1) + "\n")
    keys = list(next(iter(results.values()))[0])
    print("| per change | " + " | ".join(results) + " |")
    print("|---|" + "--:|" * len(results))
    for key in keys:
        cells = [f"{statistics.median(r[key] for r in runs):.3g}" for runs in results.values()]
        print(f"| {key} | " + " | ".join(cells) + " |")


if __name__ == "__main__":
    isolate.isolate()
    main()
