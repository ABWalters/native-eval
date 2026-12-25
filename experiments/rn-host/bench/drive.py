#!/usr/bin/env python3
"""Drives the stress screens in the React Native host, and in the baselines, with the harness's own
input and screen readers (harness/stress). Standard library only.

usage: experiments/rn-host/bench/drive.py [--runs N] [--out FILE] [--shots DIR] [--scenario S]... [stack ...]

Stacks `rn-rune` and `rn-blood` are the host with that drawing library (build.sh, bundle.sh); any
other name is one of harness/stress/stack.sh's. Runs alternate between the stacks, so that load on
the machine falls on all of them alike. The desktop session is not touched.
"""
import argparse
import json
import os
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


def command(stack, scenario):
    if stack.startswith("rn-"):
        library = part(stack.removeprefix("rn-"))
        return [part("host"), library, str(HOST / "bundles" / f"{scenario}.hbc")]
    return [str(ROOT / "harness/stress/stack.sh"), "exec", stack, scenario]


def build(stack, scenario):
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


def run_once(desktop, stack, scenario, shots):
    client = Client(desktop.env)  # before the app, so it sees a pointer and a keyboard
    screen = scenarios.Screen(client)
    log = tempfile.TemporaryFile()
    env = {**desktop.env, "RNHOST_FONTS": str(HOST / "fonts")}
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
            result.update(scenarios.busy(screen))
            shot("end")
        else:
            result["scroll"] = scenarios.scroll(screen, scenario, stress.tops(scenario), False)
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


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("stacks", nargs="*", default=["rn-rune", "rn-blood"])
    parser.add_argument("--scenario", action="append", choices=stress.SCENARIOS)
    parser.add_argument("--runs", type=int, default=1)
    parser.add_argument("--out", type=Path)
    parser.add_argument("--shots", type=Path)
    args = parser.parse_args()
    if args.shots:
        args.shots.mkdir(parents=True, exist_ok=True)
    chosen = args.scenario or stress.SCENARIOS
    for scenario in chosen:
        for stack in args.stacks:
            build(stack, scenario)
    runs, failed = {}, False
    with base.Desktop() as desktop:
        for index in range(args.runs):
            for scenario in chosen:
                # Alternating: the order turns round on every other run.
                for stack in args.stacks if index % 2 == 0 else args.stacks[::-1]:
                    try:
                        result = run_once(desktop, stack, scenario, args.shots)
                    except Exception as error:  # report it and measure the rest
                        result, failed = {"error": str(error)}, True
                    result["load"] = os.getloadavg()[0]
                    runs.setdefault(scenario, {}).setdefault(stack, []).append(result)
                    print(index, scenario, stack, json.dumps(result), flush=True)
                    if args.out:
                        args.out.write_text(json.dumps(runs, indent=1) + "\n")
    sys.exit(failed)


if __name__ == "__main__":
    os.environ.setdefault("WLR_RENDERER", "vulkan")
    main()
