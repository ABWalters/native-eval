#!/usr/bin/env python3
"""Runs the stress scenarios on every stack in a private headless sway. Standard library only.

usage: harness/stress/run.py [--runs N] [--out FILE] [--scenario S]... [stack ...]

Each stack is built by harness/stress/stack.sh. The desktop session and its buses are not touched (isolate.py).
"""
import argparse
import itertools
import json
import os
import statistics
import subprocess
import sys
import tempfile
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent)]

import bench as base  # harness/bench.py: the private sway and the memory reading  # noqa: E402
import scenarios  # noqa: E402
from isolate import isolate  # noqa: E402
from wayland import Client  # noqa: E402

STACKS = base.STACKS
SCENARIOS = ["list", "diff", "busy"]


def stack_sh(verb, stack, scenario, **kwargs):
    command = [str(HERE / "stack.sh"), verb, stack, scenario]
    return subprocess.run(command, check=True, text=True, **kwargs)


def ready(scenario):
    if scenario == "busy":
        return lambda f: scenarios.find(f, scenarios.ECHO) is not None
    x, total = scenarios.SWATCH_X[scenario], scenarios.ROWS[scenario]
    return lambda f: scenarios.shows(f, x, total, 0)


def tops(scenario):
    """Where each row starts in the whole list, in pixels."""
    rows = json.loads((base.CACHE / "stress-data" / f"{scenario}.json").read_text())
    heights = (row.get("height", 19) for row in rows)
    return list(itertools.accumulate(heights, initial=0))[:-1]


def memory(process):
    found = base.memory(process.pid)
    return {"pss_mib": found["pss_mib"], "gpu_mib": found["gpu_mib"]}


def run_once(desktop, stack, scenario, notch):
    client = Client(desktop.env)  # before the app, so it sees a pointer and a keyboard
    screen = scenarios.Screen(client)
    screen.sleep(0.3)
    log = tempfile.TemporaryFile()
    start = time.monotonic()
    process = subprocess.Popen([str(HERE / "stack.sh"), "exec", stack, scenario],
                               env=desktop.env, stdout=log, stderr=log, start_new_session=True)
    app = base.App.__new__(base.App)  # only its way of stopping a process tree is wanted
    app.process = process
    try:
        first = screen.wait(ready(scenario), 120)
        if first is None:
            log.seek(0)
            raise RuntimeError("nothing showed: " + log.read()[-600:].decode(errors="replace"))
        result = {"first_rows_ms": 1000 * (first.stamp - start)}
        screen.sleep(4)
        result["start_memory"] = memory(process)
        if scenario == "busy":
            result.update(scenarios.busy(screen))
        else:
            result["scroll"] = scenarios.scroll(screen, scenario, tops(scenario), notch)
            result["jump_to_end_ms"] = scenarios.jump_to_end(screen, scenario)
            screen.sleep(3)
        result["end_memory"] = memory(process)
        return result
    finally:
        app.stop()
        client.sock.close()


def merge(runs):
    """The median of every number across runs."""
    first = runs[0]
    if isinstance(first, dict):
        return {k: merge([r[k] for r in runs if isinstance(r, dict)]) for k in first}
    values = [r for r in runs if isinstance(r, (int, float))]
    return round(statistics.median(values), 1) if values else None


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("stacks", nargs="*", default=STACKS)
    parser.add_argument("--scenario", action="append", choices=SCENARIOS)
    parser.add_argument("--runs", type=int, default=5)
    parser.add_argument("--wheel-notches", action="store_true",
                        help="scroll with mouse wheel steps, not continuous deltas")
    parser.add_argument("--out", type=Path, help="also write the results as JSON")
    args = parser.parse_args()
    isolate()
    chosen = args.scenario or SCENARIOS
    for scenario in chosen:
        for stack in args.stacks:
            stack_sh("build", stack, scenario)
    results = {}
    with base.Desktop() as desktop:
        for scenario in chosen:
            for stack in args.stacks:
                try:
                    runs = [run_once(desktop, stack, scenario, args.wheel_notches)
                            for _ in range(args.runs)]
                    result = merge(runs)
                except Exception as error:  # report it and measure the rest
                    result = {"error": str(error)}
                results.setdefault(scenario, {})[stack] = result
                print(scenario, stack, json.dumps(result), flush=True)
                if args.out:
                    args.out.write_text(json.dumps(results, indent=2) + "\n")
    sys.exit(any("error" in r for by_stack in results.values() for r in by_stack.values()))


if __name__ == "__main__":
    os.environ.setdefault("WLR_RENDERER", "vulkan")
    main()
