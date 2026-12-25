#!/usr/bin/env python3
"""Where a React host's time goes. Standard library only.

usage: harness/stress/trace.py <react-blood|react-rune> <list|diff|busy>

Runs one screen with `PR_TRACE=1` and splits its delays into the bridge's steps. Each line is
`TRACE <CLOCK_MONOTONIC us> <js|host> <step> <bytes>`; the probe's clock is the same.
"""
import argparse
import statistics
import subprocess
import sys
import tempfile
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent)]

import bench as base  # noqa: E402
import scenarios  # noqa: E402
from isolate import isolate  # noqa: E402
from run import memory, ready, stack_sh  # noqa: E402
from wayland import Client  # noqa: E402


def read(log):
    log.seek(0)
    found = []
    for line in log.read().decode(errors="replace").splitlines():
        parts = line.split()
        if len(parts) == 5 and parts[0] == "TRACE":
            found.append((int(parts[1]) / 1000, parts[2], parts[3], int(parts[4])))
    return sorted(found)


def steps(events, side, step):
    return [(t, n) for t, s, e, n in events if s == side and e == step]


def after(marks, t):
    return next((m for m in marks if m[0] >= t), None)


def show(name, values, unit="ms"):
    if values:
        values = sorted(values)
        p95 = values[min(len(values) - 1, int(len(values) * 0.95))]
        print(f"  {name:34} {statistics.median(values):9.1f} {p95:9.1f} {unit}  n={len(values)}")


def messages(events):
    """Each tree React wrote, with when each step reached it."""
    marks = {k: steps(events, *k) for k in (
        ("js", "committed"), ("js", "encoded"), ("js", "serialised"), ("js", "written"),
        ("host", "line"), ("host", "decoded"), ("host", "applied"), ("host", "drawn"))}
    found = []
    # The nth line the host saw is the nth tree written. A host may skip a tree a newer one has
    # replaced: that tree counts as applied when the newer one is.
    for i, (line, _) in enumerate(marks["host", "line"][:len(marks["js", "written"])]):
        m = {e: marks["js", e][i][0] for e in ("committed", "encoded", "serialised", "written")}
        m["bytes"], m["line"] = marks["js", "written"][i][1], line
        for step, since in (("decoded", line), ("applied", line)):
            mark = after(marks["host", step], since)
            m[step] = mark[0] if mark else None
        if m["applied"] is None:
            continue
        drawn = after(marks["host", "drawn"], m["applied"])
        m["drawn"] = drawn[0] if drawn else None
        found.append(m)
    return found


def per_message(events, since):
    found = [m for m in messages(events) if m["committed"] >= since]
    print(f" per tree sent ({len(found)} trees)")
    show("size", [m["bytes"] / 1024 for m in found], "KiB")
    show("encode (React tree to protocol)", [m["encoded"] - m["committed"] for m in found])
    show("JSON.stringify", [m["serialised"] - m["encoded"] for m in found])
    show("write to the pipe", [m["written"] - m["serialised"] for m in found])
    show("serialised until host has the line", [m["line"] - m["serialised"] for m in found])
    show("host JSON decode", [m["decoded"] - m["line"] for m in found])
    show("host apply", [m["applied"] - m["decoded"] for m in found])
    show("applied until next frame drawn",
         [m["drawn"] - m["applied"] for m in found if m["drawn"]])
    draws = zip(steps(events, "host", "draw"), steps(events, "host", "drawn"))
    show("host draw (build the frame)", [b[0] - a[0] for a, b in draws if a[0] >= since])
    reads = [r for r in steps(events, "host", "read") if r[0] >= since]
    show("bytes per host read", [n / 1024 for _, n in reads], "KiB")


def busy(screen, log, taps=30):
    """Taps the button and follows each tap through the bridge."""
    frame = screen.client.frame
    button = scenarios.find(frame, scenarios.BUTTON)
    screen.client.move(*button)
    screen.sleep(0.3)
    samples = []
    for i in range(taps):
        screen.sleep(0.45 + 0.011 * (i % 7))
        old = screen.client.frame.rgb(*button)
        sent = time.monotonic() * 1000
        screen.client.button(True)
        screen.client.button(False)
        seen = screen.wait(lambda f: not scenarios.near(f.rgb(*button), old, 2), 5)
        if seen:
            samples.append((sent, seen.stamp * 1000))
    screen.sleep(0.5)
    events = read(log)
    trees = messages(events)
    parts = {}
    for sent, seen in samples:
        press = after(sorted(steps(events, "host", "press") + steps(events, "host", "event")), sent)
        event = press and after(steps(events, "js", "event"), press[0])
        tree = event and next((m for m in trees if m["committed"] >= event[0]), None)
        if not tree:
            continue
        drawn = tree["drawn"] or tree["applied"]  # Rune draws inside `rune-embed`, unmarked
        for name, a, b in (
                ("tap until host sends the press", sent, press[0]),
                ("press until React has it", press[0], event[0]),
                ("React render and reconcile", event[0], tree["committed"]),
                ("encode and stringify", tree["committed"], tree["serialised"]),
                ("transfer to host", tree["serialised"], tree["line"]),
                ("host decode and apply", tree["line"], tree["applied"]),
                ("wait and draw", tree["applied"], drawn),
                ("layout, present and capture", drawn, seen),
                ("TOTAL", sent, seen)):
            parts.setdefault(name, []).append(b - a)
    print(" one tap, start to screen")
    for name, values in parts.items():
        show(name, values)
    per_message(events, samples[0][0])


def scrolling(screen, log, scenario, tops):
    began = time.monotonic() * 1000
    result = scenarios.scroll(screen, scenario, tops)
    print(f" scrolling: {result['frames_per_s']:.0f} frames/s")
    events = read(log)
    renders = [(after(steps(events, "js", "committed"), t), t)
               for t, _ in steps(events, "js", "event") if t > began]
    show("React render after a wheel event", [c[0] - t for c, t in renders if c])
    per_message(events, began)


def startup(events, start, shown):
    trees = messages(events)
    loaded = steps(events, "js", "loaded")
    print(" start until the first rows")
    if not loaded or not trees:
        print(f"  first rows after {shown - start:.0f} ms; no matching trace")
        return
    first = trees[0]
    for name, a, b in (
            ("launch until JavaScript is loaded", start, loaded[0][0]),
            ("first React render (with data)", loaded[0][0], first["committed"]),
            ("encode", first["committed"], first["encoded"]),
            ("JSON.stringify", first["encoded"], first["serialised"]),
            ("transfer to host", first["serialised"], first["line"]),
            ("host decode", first["line"], first["decoded"]),
            ("host apply, layout and first frame", first["decoded"], shown),
            ("TOTAL", start, shown)):
        print(f"  {name:34} {b - a:9.1f} ms")
    print(f"  {'first tree size':34} {first['bytes'] / 1024 / 1024:9.2f} MiB")


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("stack", choices=["react-blood", "react-rune"])
    parser.add_argument("scenario", choices=["list", "diff", "busy"])
    args = parser.parse_args()
    isolate()
    stack_sh("build", args.stack, args.scenario, stdout=subprocess.DEVNULL,
             stderr=subprocess.DEVNULL)
    print(args.stack, args.scenario, "(median, p95)")
    with base.Desktop() as desktop, tempfile.TemporaryFile() as log:
        client = Client(desktop.env)
        screen = scenarios.Screen(client)
        screen.sleep(0.3)
        start = time.monotonic()
        process = subprocess.Popen(
            [str(HERE / "stack.sh"), "exec", args.stack, args.scenario],
            env={**desktop.env, "PR_TRACE": "1"}, stdout=log, stderr=log, start_new_session=True)
        app = base.App.__new__(base.App)
        app.process = process
        try:
            first = screen.wait(ready(args.scenario), 120)
            screen.sleep(3)
            startup(read(log), start * 1000, first.stamp * 1000)
            print(f"  memory {memory(process)['pss_mib']:.0f} MiB (whole process tree)")
            if args.scenario == "busy":
                busy(screen, log)
            else:
                from run import tops
                scrolling(screen, log, args.scenario, tops(args.scenario))
        finally:
            app.stop()


if __name__ == "__main__":
    import os
    os.environ.setdefault("WLR_RENDERER", "vulkan")
    main()
