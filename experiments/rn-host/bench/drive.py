#!/usr/bin/env python3
"""Drives the stress screens in the React Native host, and in the baselines, with the harness's own
input and screen readers (harness/stress). Standard library only.

usage: experiments/rn-host/bench/drive.py [--runs N] [--out FILE] [--shots DIR] [--scenario S]... [stack ...]

Stacks `rn-rune` and `rn-blood` are the host with that drawing library (build.sh, bundle.sh); `gpui` is the built
experiments/react-native-gpui of the checkout in `NATIVE_EVAL_GPUI`, and any other name is one of
harness/stress/stack.sh's. Runs alternate between the stacks, so that load on
the machine falls on all of them alike. The desktop session is not touched.

Each result has `cpu`: CPU time per changed frame on screen while scrolling, or while the busy
screen is measured. For the host's stacks it is also split into apply, measure and draw.
"""
import argparse
import json
import os
import signal
import subprocess
import sys
import tempfile
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path[:0] = [str(ROOT / "harness/stress"), str(ROOT / "harness")]

import bench as base  # noqa: E402
import run as stress  # noqa: E402
import scenarios  # noqa: E402
from wayland import Client  # noqa: E402

HOST = base.CACHE / "rn-host"


def part(name):
    return subprocess.check_output([str(HERE.parent / "lib.sh"), name], text=True).strip()


class Screen(scenarios.Screen):
    """Also counts the changed frames."""

    frames, counted = 0, None

    def pump(self, timeout):
        super().pump(timeout)
        if self.seen != self.counted:
            self.counted = self.seen
            self.frames += 1


def command(stack, scenario):
    if stack == "gpui":
        return [str(Path(os.environ["NATIVE_EVAL_GPUI"]) / "stack.sh"), "exec", stack, scenario]
    if stack.startswith("rn-"):
        library = part(stack.removeprefix("rn-"))
        return [part("host"), library, str(HOST / "bundles" / f"{scenario}.hbc")]
    return [str(ROOT / "harness/stress/stack.sh"), "exec", stack, scenario]


def build(stack, scenario):
    if stack == "gpui":
        return  # built beforehand, by that experiment's stage.sh
    if stack.startswith("rn-"):
        subprocess.run([str(HERE.parent / "bundle.sh"), scenario], check=True,
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    else:
        stress.stack_sh("build", stack, scenario, capture_output=True)


def save(frame, path):
    """The capture as a PPM file."""
    pixels = bytearray()
    for y in range(frame.height):
        for x in range(frame.width):
            pixels.extend(frame.rgb(x, y))
    path.write_bytes(f"P6 {frame.width} {frame.height} 255\n".encode() + pixels)


def host_stats(process, path):
    path.unlink(missing_ok=True)
    process.send_signal(signal.SIGUSR1)
    deadline = time.monotonic() + 5
    while not path.exists():
        if time.monotonic() > deadline:
            raise RuntimeError("the host wrote no stats")
        time.sleep(0.01)
    return json.loads(path.read_text())


def cpu_during(screen, process, stats_path, act):
    """Runs `act` and returns what it gave, and the CPU time per changed frame while it ran."""
    def sample():
        ticks = sum(base.process_tree(process.pid).values())
        parts = host_stats(process, stats_path) if stats_path else {}
        return screen.frames, ticks * 1000 / os.sysconf("SC_CLK_TCK"), parts

    frames, total, before = sample()
    result = act()
    frames_after, total_after, after = sample()
    count = max(1, frames_after - frames)
    cpu = {"frames": count, "process_ms_per_frame": (total_after - total) / count}
    for part in ("apply", "measure", "draw", "host"):
        if stats_path:
            cpu[f"{part}_ms_per_frame"] = (after[f"{part}_ns"] - before[f"{part}_ns"]) / 1e6 / count
    return result, cpu


def run_once(desktop, stack, scenario, shots):
    client = Client(desktop.env)  # before the app, so it sees a pointer and a keyboard
    screen = Screen(client)
    log = tempfile.TemporaryFile()
    env = {**desktop.env, "RNHOST_FONTS": str(HOST / "fonts")}
    stats_path = None
    if stack.startswith("rn-"):
        stats_path = HOST / f"stats-{os.getpid()}.json"
        env["RNHOST_STATS"] = str(stats_path)
    client.capture()
    screen.sleep(0.3)
    start = time.monotonic()
    process = subprocess.Popen(command(stack, scenario), env=env, stdout=log, stderr=log,
                               start_new_session=True)
    app = base.App.__new__(base.App)  # only its way of stopping a process tree is wanted
    app.process = process

    def shot(name):
        if shots and client.frame is not None:
            save(client.frame, shots / f"{stack}-{scenario}-{name}.ppm")

    try:
        first = screen.wait(stress.ready(scenario), 60)
        if first is None:
            shot("nothing")
            log.seek(0)
            raise RuntimeError("nothing showed: " + log.read()[-800:].decode(errors="replace"))
        result = {"first_rows_ms": 1000 * (first.stamp - start)}
        screen.sleep(4)
        shot("start")
        result["start_memory"] = stress.memory(process)
        if scenario == "busy":
            busy, result["cpu"] = cpu_during(
                screen, process, stats_path, lambda: scenarios.busy(screen))
            result.update(busy)
            shot("end")
        else:
            result["scroll"], result["cpu"] = cpu_during(
                screen, process, stats_path,
                lambda: scenarios.scroll(screen, scenario, stress.tops(scenario), False))
            shot("scrolled")
            result["jump_to_end_ms"] = scenarios.jump_to_end(screen, scenario)
            screen.sleep(3)
            shot("end")
        result["end_memory"] = stress.memory(process)
        if process.poll() is not None:
            raise RuntimeError(f"the app exited with {process.returncode}")
        return result
    finally:
        app.stop()
        client.sock.close()


def wait_for_quiet(limit, patience=900):
    """Holds a run back while other work keeps the machine busy. The load is recorded either way."""
    deadline = time.monotonic() + patience
    while os.getloadavg()[0] > limit and time.monotonic() < deadline:
        time.sleep(10)


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("stacks", nargs="*", default=["rn-rune", "rn-blood"])
    parser.add_argument("--scenario", action="append", choices=stress.SCENARIOS)
    parser.add_argument("--runs", type=int, default=1)
    parser.add_argument("--out", type=Path)
    parser.add_argument("--shots", type=Path)
    parser.add_argument("--max-load", type=float, default=4.0,
                        help="wait up to 15 minutes for the load average to fall to this")
    args = parser.parse_args()
    if args.shots:
        args.shots.mkdir(parents=True, exist_ok=True)
    chosen = args.scenario or stress.SCENARIOS
    for scenario in chosen:
        for stack in args.stacks:
            build(stack, scenario)
    # A run cut short carries on where it stopped: finished runs in --out are kept.
    runs = json.loads(args.out.read_text()) if args.out and args.out.exists() else {}
    failed = False
    with base.Desktop() as desktop:
        for index in range(args.runs):
            for scenario in chosen:
                # Alternating: the order turns round on every other run.
                for stack in args.stacks if index % 2 == 0 else args.stacks[::-1]:
                    done = runs.setdefault(scenario, {}).setdefault(stack, [])
                    if len(done) > index and "error" not in done[index]:
                        continue
                    del done[index:]
                    wait_for_quiet(args.max_load)
                    load = os.getloadavg()[0]
                    try:
                        result = run_once(desktop, stack, scenario, args.shots)
                    except Exception as error:  # report it and measure the rest
                        result, failed = {"error": str(error)}, True
                    result["load"] = load
                    done.append(result)
                    print(index, scenario, stack, json.dumps(result), flush=True)
                    if args.out:
                        part = args.out.with_suffix(".part")
                        part.write_text(json.dumps(runs, indent=1) + "\n")
                        part.replace(args.out)
    sys.exit(failed)


if __name__ == "__main__":
    os.environ.setdefault("WLR_RENDERER", "vulkan")
    main()
