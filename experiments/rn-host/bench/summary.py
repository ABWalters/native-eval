#!/usr/bin/env python3
"""Tables from drive.py's JSON: per scenario and metric, the median (and range) of each stack. The
first two stacks are compared: one wins a metric only when the gap is over 10% of the larger median
and over each stack's interquartile range.

usage: experiments/rn-host/bench/summary.py results.json
"""
import json
import statistics
import sys

# (label, path into a run, whether more is better)
METRICS = [
    ("first rows ms", "first_rows_ms", False),
    ("frames/s", "scroll.frames_per_s", True),
    ("frame p95 ms", "scroll.frame_ms.p95", False),
    ("gaps over 25 ms", "scroll.gaps_over_25ms", False),
    ("blank frames", "scroll.blank_frames", False),
    ("jump to end ms", "jump_to_end_ms", False),
    ("tap ms", "tap.ms.median", False),
    ("tap p95 ms", "tap.ms.p95", False),
    ("key ms", "key.ms.median", False),
    ("key p95 ms", "key.ms.p95", False),
    ("taps missed", "tap.missed", False),
    ("keys missed", "key.missed", False),
    ("row updates/s", "row_updates_per_s", True),
    ("CPU ms/frame, process", "cpu.process_ms_per_frame", False),
    ("CPU ms/frame, apply", "cpu.apply_ms_per_frame", False),
    ("CPU ms/frame, measure", "cpu.measure_ms_per_frame", False),
    ("CPU ms/frame, draw", "cpu.draw_ms_per_frame", False),
    ("CPU ms/frame, host", "cpu.host_ms_per_frame", False),
]


def values(runs, path):
    found = []
    for run in runs:
        for key in path.split("."):
            run = run.get(key) if isinstance(run, dict) else None
        if isinstance(run, (int, float)):
            found.append(run)
        elif isinstance(run, dict):  # memory: add its parts
            found.append(sum(run.values()))
    return found


def spread(found):
    q1, _, q3 = statistics.quantiles(found, n=4)
    return q3 - q1


def winner(stacks, a, b, more_is_better):
    if len(a) < 2 or len(b) < 2:
        return "-"
    x, y = statistics.median(a), statistics.median(b)
    gap = abs(x - y)
    if not gap or gap <= 0.1 * max(abs(x), abs(y)) or gap <= max(spread(a), spread(b)):
        return "no winner"
    return stacks[0] if (x > y) == more_is_better else stacks[1]


def number(value):
    return f"{value:.0f}" if abs(value) >= 100 else f"{value:.1f}" if abs(value) >= 10 else f"{value:.2f}"


def main():
    results = json.load(open(sys.argv[1]))
    for scenario, by_stack in results.items():
        stacks = list(by_stack)
        errors = {s: sum("error" in r for r in runs) for s, runs in by_stack.items()}
        print(f"\n### {scenario}\n")
        print("| Metric | " + " | ".join(stacks) + f" | {stacks[0]} or {stacks[1]} |")
        print("|---|" + "--:|" * len(stacks) + "---|")
        metrics = list(METRICS)
        for when in ("start", "end"):
            memory = by_stack[stacks[0]][0].get(f"{when}_memory") or {}
            metrics += [(f"{when} memory, {key}", f"{when}_memory.{key}", False) for key in memory]
        for label, path, more in metrics:
            found = [values(by_stack[s], path) for s in stacks]
            if not any(found):
                continue
            cells = [f"{number(statistics.median(f))} ({number(min(f))}–{number(max(f))})"
                     if f else "-" for f in found]
            print(f"| {label} | " + " | ".join(cells)
                  + f" | {winner(stacks, found[0], found[1], more)} |")
        print("\nFailed runs: " + ", ".join(f"{s} {n}" for s, n in errors.items()))
        loads = [r["load"] for runs in by_stack.values() for r in runs]
        print(f"Load average during the runs: {min(loads):.1f} to {max(loads):.1f}")


if __name__ == "__main__":
    main()
