#!/usr/bin/env python3
"""Linux measurements, the same way for every stack. Standard library only.

usage: harness/bench.py [--runs N] [--memory-runs N] [--idle-seconds S] [--out FILE] [stack ...]

Each stack is built with harness/stack.sh, then measured in a private headless sway (390x844,
Vulkan renderer). The desktop session is not touched. Needs sway, grim and binutils; GPU memory
needs nvidia-smi and is left empty without it.

  size     the files the app needs beyond the system's libraries, and their gzip -9 total
  startup  process launch to inbox text on screen, warm caches, median and 95th percentile
  memory   PSS and private memory of the whole process tree, on the inbox and with a diff open
  gpu      memory nvidia-smi lists for the app's processes (the compositor is not counted)
  idle     CPU time of the process tree while nothing happens, as a percentage of one core

WGPU_LIB_DIR=dir adds that libwgpu_native.so to the library path, to measure a patched build.
"""
import argparse
import glob
import gzip
import json
import os
import re
import shutil
import signal
import statistics
import subprocess
import sys
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE = Path(os.environ.get("NATIVE_EVAL_CACHE", Path.home() / ".cache/native-eval"))
STACKS = ["react-native", "exact", "rune", "blood", "react-blood", "react-rune", "tauri"]
SIZE = (390, 844)
# The first inbox row. Exact's title bar pushes it down.
TAP = {"exact": (190, 200)}


def stack_sh(verb, stack, **kwargs):
    command = [str(ROOT / "harness/stack.sh"), verb, stack, "linux"]
    return subprocess.run(command, check=True, text=True, capture_output=True, **kwargs).stdout


def binary(stack):
    return Path(stack_sh("bin", stack).strip().splitlines()[-1])


# --- size ---

def is_elf(path):
    with open(path, "rb") as file:
        return file.read(4) == b"\x7fELF"


def shipped_files(stack):
    """The files to copy to another machine with the same system libraries."""
    main = binary(stack)
    out = main.parent
    if stack == "react-native":
        files = [main, out / "index.bundle.js", *(p for p in (out / "assets").rglob("*"))]
    elif stack == "exact":
        files = [main, *out.glob("*.exact")]
    elif stack == "react-blood":
        files = [main, out / "window", out / "qjs", out / "app.mjs", *(out / "fonts").glob("*.ttf")]
    elif stack == "react-rune":
        files = [main, out / "window", out / "qjs", out / "app.mjs"]
    else:
        files = [main]
    files = [f for f in files if f.is_file()]
    for elf in [f for f in files if is_elf(f)]:
        listed = subprocess.run(["ldd", str(elf)], text=True, capture_output=True).stdout
        for library in re.findall(r"=> (/\S+)", listed):
            if not library.startswith(("/usr/", "/lib")) and Path(library) not in files:
                files.append(Path(library))
    return files


def sizes(stack):
    raw = stripped = packed = 0
    with tempfile.TemporaryDirectory(dir=CACHE) as tmp:
        for index, path in enumerate(shipped_files(stack)):
            raw += path.stat().st_size
            copy = Path(tmp) / str(index)
            if is_elf(path):
                subprocess.run(["strip", "-o", str(copy), str(path)], check=True)
            else:
                shutil.copy(path, copy)
            data = copy.read_bytes()
            stripped += len(data)
            packed += len(gzip.compress(data, 9))
    return {"files_mb": raw / 1e6, "stripped_mb": stripped / 1e6, "gzip_mb": packed / 1e6}


# --- the running app ---

class Desktop:
    """A private headless sway."""

    def __enter__(self):
        self.dir = Path(tempfile.mkdtemp(prefix="bench.", dir=os.environ["XDG_RUNTIME_DIR"]))
        config = self.dir / "sway.conf"
        config.write_text(f"output HEADLESS-1 resolution {SIZE[0]}x{SIZE[1]} scale 1\n"
                          "default_border none\ndefault_floating_border none\n")
        self.env = {k: v for k, v in os.environ.items()
                    if k not in ("WAYLAND_DISPLAY", "DISPLAY", "SWAYSOCK",
                                 "HYPRLAND_INSTANCE_SIGNATURE")}
        self.env.update(XDG_RUNTIME_DIR=str(self.dir), GDK_BACKEND="wayland")
        for name in ("DATA", "CACHE", "CONFIG"):
            self.env[f"XDG_{name}_HOME"] = str(CACHE / "bench-xdg" / name.lower())
        sway_env = {**self.env, "WLR_BACKENDS": "headless", "WLR_LIBINPUT_NO_DEVICES": "1",
                    "WLR_RENDERER": os.environ.get("WLR_RENDERER", "vulkan")}
        self.sway = subprocess.Popen(["sway", "-c", str(config)], env=sway_env,
                                     stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(100):
            if (self.dir / "wayland-1").exists():
                break
            time.sleep(0.1)
        else:
            raise RuntimeError("sway did not start")
        self.env["WAYLAND_DISPLAY"] = "wayland-1"
        return self

    def __exit__(self, *_):
        self.sway.terminate()
        self.sway.wait()
        shutil.rmtree(self.dir, ignore_errors=True)

    def pixels(self):
        """The area below any title bar."""
        ppm = subprocess.check_output(
            ["grim", "-t", "ppm", "-g", "10,60 370x500", "-"], env=self.env)
        return ppm.split(b"\n", 3)[3]

    def inbox_shown(self):
        """Dark text on a light page: a blank window or a splash fails."""
        reds = self.pixels()[::3]
        dark = sum(v < 90 for v in reds) / len(reds)
        light = sum(v > 230 for v in reds) / len(reds)
        return 0.012 < dark < 0.3 and light > 0.6

    def click(self, x, y):
        subprocess.run([str(ROOT / "harness/tap.py"), str(x), str(y)], env=self.env, check=True)


def process_tree(root):
    """PIDs and CPU ticks of a session's live processes."""
    found = {}
    for stat in glob.glob("/proc/[0-9]*/stat"):
        try:
            text = Path(stat).read_text()
        except OSError:
            continue
        fields = text[text.rindex(")") + 2:].split()
        if int(fields[3]) == root and fields[0] != "Z":
            found[int(stat.split("/")[2])] = int(fields[11]) + int(fields[12])
    return found


class App:
    def __init__(self, desktop, stack):
        env = dict(desktop.env)
        if extra := os.environ.get("WGPU_LIB_DIR"):
            env["LD_LIBRARY_PATH"] = extra
        self.desktop = desktop
        for _ in range(100):
            if not desktop.inbox_shown():
                break
            time.sleep(0.05)
        self.log = tempfile.TemporaryFile()
        self.start = time.monotonic()
        self.process = subprocess.Popen(
            [str(ROOT / "harness/stack.sh"), "exec", stack, "linux"], env=env,
            stdout=self.log, stderr=self.log, start_new_session=True)

    def wait_for_inbox(self, timeout=30):
        while time.monotonic() - self.start < timeout:
            began = time.monotonic()
            if self.desktop.inbox_shown():
                # The frame was on screen at some point during the capture: take the midpoint.
                return (began + time.monotonic()) / 2 - self.start
        self.log.seek(0)
        raise RuntimeError("no inbox: " + self.log.read()[-600:].decode(errors="replace"))

    def stop(self):
        for sign in (signal.SIGTERM, signal.SIGKILL):
            for pid in process_tree(self.process.pid):
                try:
                    os.kill(pid, sign)
                except ProcessLookupError:
                    pass
            for _ in range(60):
                self.process.poll()
                if not process_tree(self.process.pid):
                    return
                time.sleep(0.05)


def memory(root):
    pss = private = 0.0
    pids = process_tree(root)
    for pid in pids:
        rollup = Path(f"/proc/{pid}/smaps_rollup").read_text()
        kb = {k: int(v) for k, v in re.findall(r"^(\w+):\s+(\d+) kB", rollup, re.M)}
        pss += kb["Pss"] / 1024
        private += (kb["Private_Clean"] + kb["Private_Dirty"]) / 1024
    gpu = None
    if shutil.which("nvidia-smi"):
        listed = subprocess.check_output(["nvidia-smi", "-q", "-d", "PIDS"], text=True)
        used = re.findall(r"Process ID\s+: (\d+).*?Used GPU Memory\s+: (\d+) MiB", listed, re.S)
        gpu = sum(int(mib) for pid, mib in used if int(pid) in pids)
    return {"pss_mib": pss, "private_mib": private, "gpu_mib": gpu}


def median(rows):
    return {key: None if rows[0][key] is None else statistics.median(r[key] for r in rows)
            for key in rows[0]}


def measure(desktop, stack, args):
    result = sizes(stack)
    times = []
    for run in range(-1, args.runs):  # run -1 warms the caches and is dropped
        app = App(desktop, stack)
        try:
            seconds = app.wait_for_inbox()
        finally:
            app.stop()
        if run >= 0:
            times.append(seconds * 1000)
    times.sort()
    result["startup_ms"] = statistics.median(times)
    result["startup_p95_ms"] = times[min(len(times) - 1, int(0.95 * len(times)))]

    inbox, diff = [], []
    for _ in range(args.memory_runs):
        app = App(desktop, stack)
        try:
            app.wait_for_inbox()
            time.sleep(6)
            inbox.append(memory(app.process.pid))
            before = desktop.pixels()
            desktop.click(*TAP.get(stack, (190, 180)))
            time.sleep(4)
            if desktop.pixels() == before:
                raise RuntimeError("the tap did not open a diff")
            diff.append(memory(app.process.pid))
        finally:
            app.stop()
    result.update({f"inbox_{k}": v for k, v in median(inbox).items()})
    result.update({f"diff_{k}": v for k, v in median(diff).items()})

    app = App(desktop, stack)
    try:
        app.wait_for_inbox()
        time.sleep(8)
        windows = []
        for _ in range(3):
            before, began = process_tree(app.process.pid), time.monotonic()
            time.sleep(args.idle_seconds)
            after = process_tree(app.process.pid)
            ticks = sum(after[p] - before.get(p, 0) for p in after)
            windows.append(100 * ticks / os.sysconf("SC_CLK_TCK") / (time.monotonic() - began))
        result["idle_cpu_percent"] = statistics.median(windows)
    finally:
        app.stop()
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("stacks", nargs="*", default=STACKS)
    parser.add_argument("--runs", type=int, default=30, help="startup runs")
    parser.add_argument("--memory-runs", type=int, default=5)
    parser.add_argument("--idle-seconds", type=float, default=30)
    parser.add_argument("--out", type=Path, help="also write the results as JSON")
    args = parser.parse_args()
    results = {}
    for stack in args.stacks:
        stack_sh("build", stack)
    with Desktop() as desktop:
        for stack in args.stacks:
            try:
                results[stack] = measure(desktop, stack, args)
            except Exception as error:  # report it and measure the rest
                results[stack] = {"error": str(error)}
            print(stack, json.dumps(
                {k: round(v, 2) if isinstance(v, float) else v for k, v in results[stack].items()}
            ), flush=True)
            if args.out:
                args.out.write_text(json.dumps(results, indent=2) + "\n")
    sys.exit(any("error" in r for r in results.values()))


if __name__ == "__main__":
    main()
