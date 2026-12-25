#!/usr/bin/env python3
"""Checks, before timing, that both drawing libraries put every box in the same place: within 1 pt,
on each stress screen as it first settles. Text is measured by the library, so this can differ.

usage: experiments/rn-host/bench/boxes.py [--shots DIR]
"""
import os
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import drive  # noqa: E402
import scenarios  # noqa: E402
from wayland import Client  # noqa: E402

LIMIT = 1.0


def boxes(desktop, stack, scenario):
    out = drive.HOST / f"boxes-{stack}-{scenario}.txt"
    out.unlink(missing_ok=True)
    client = Client(desktop.env)
    screen = scenarios.Screen(client)
    env = {**desktop.env, "RNHOST_FONTS": str(drive.HOST / "fonts"), "RNHOST_BOXES": str(out)}
    client.capture()
    process = subprocess.Popen(drive.command(stack, scenario), env=env, stdout=subprocess.DEVNULL,
                               stderr=subprocess.DEVNULL)
    try:
        if screen.wait(drive.stress.ready(scenario), 60) is None:
            raise RuntimeError(f"{stack} {scenario}: nothing showed")
        screen.sleep(4)
        # The busy screen changes all the time, but only what is inside its boxes.
        process.send_signal(19)  # SIGSTOP, so the file is not read half written
        return [line.split() for line in out.read_text().splitlines()]
    finally:
        process.kill()
        process.wait()
        client.sock.close()


def main():
    worst_of_all = 0.0
    for scenario in drive.stress.SCENARIOS:
        drive.build("rn-rune", scenario)
    with drive.base.Desktop() as desktop:
        for scenario in drive.stress.SCENARIOS:
            a, b = (boxes(desktop, stack, scenario) for stack in ("rn-rune", "rn-blood"))
            if [row[:2] for row in a] != [row[:2] for row in b]:
                print(f"{scenario}: the trees differ ({len(a)} and {len(b)} nodes)")
                worst_of_all = float("inf")
                continue
            deltas = [max(abs(float(p) - float(q)) for p, q in zip(x[2:], y[2:]))
                      for x, y in zip(a, b)]
            over = sum(d > LIMIT for d in deltas)
            worst_of_all = max(worst_of_all, *deltas)
            print(f"{scenario}: {len(a)} boxes, largest difference {max(deltas):.2f} pt, "
                  f"{over} over {LIMIT} pt")
    print("PASS" if worst_of_all <= LIMIT else "FAIL")
    sys.exit(worst_of_all > LIMIT)


if __name__ == "__main__":
    os.environ.setdefault("WLR_RENDERER", "vulkan")
    main()
