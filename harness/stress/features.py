#!/usr/bin/env python3
"""Two features every stack either has or lacks, tried from outside. Standard library only.

usage: harness/stress/features.py [--shots DIR] [stack ...]    (run run.py first: it builds)

  screen reader  the first row's title is in the AT-SPI accessibility tree
  selection      dragging across the title changes how it is drawn, and it stays that way

A screenshot of the list, which has emoji and non-Latin rows near the top, goes to --shots.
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
sys.path[:0] = [str(HERE), str(HERE.parent)]

import bench as base  # noqa: E402
import scenarios  # noqa: E402
from run import STACKS, ready  # noqa: E402
from wayland import Client  # noqa: E402


def title_area(frame, top):
    return b"".join(bytes(frame.data[y * frame.stride + 160: y * frame.stride + 800])
                    for y in range(top, top + 18))


def select(screen):
    """Drags along row 0's title, which starts 40 px in and level with its swatch."""
    rows = scenarios.visible_rows(screen.client.frame, scenarios.SWATCH_X["list"], 10_000)
    top, client = rows[0][1], screen.client
    before = title_area(client.frame, top)
    client.move(42, top + 9)
    screen.sleep(0.2)
    client.button(True)
    for x in range(42, 160, 8):
        client.move(x, top + 9)
        screen.sleep(0.03)
    client.button(False)
    screen.sleep(1)
    return title_area(client.frame, top) != before


def check(stack, shots):
    with base.Desktop() as desktop:
        data = base.CACHE / "stress-data" / "list.json"
        title = json.loads(data.read_text())[0]["title"]
        # As when a screen reader starts: toolkits publish their tree only when asked to.
        subprocess.run(["busctl", "--user", "set-property", "org.a11y.Bus", "/org/a11y/bus",
                        "org.a11y.Status", "IsEnabled", "b", "true"], env=desktop.env, check=True)
        address = subprocess.check_output(["busctl", "--user", "call", "org.a11y.Bus",
                                           "/org/a11y/bus", "org.a11y.Bus", "GetAddress"],
                                          env=desktop.env, text=True).split('"')[1]
        # The private accessibility bus cannot activate its registry: start it by hand.
        registry = subprocess.Popen(["/usr/lib/at-spi2-registryd"],
                                    env={**desktop.env, "AT_SPI_BUS_ADDRESS": address},
                                    stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        client = Client(desktop.env)
        screen = scenarios.Screen(client)
        process = subprocess.Popen([str(HERE / "stack.sh"), "exec", stack, "list"],
                                   env=desktop.env, start_new_session=True,
                                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        app = base.App.__new__(base.App)
        app.process = process
        try:
            if screen.wait(ready("list"), 120) is None:
                raise RuntimeError("nothing showed")
            screen.sleep(4)
            if shots:
                subprocess.run(["grim", str(shots / f"{stack}-list.png")], env=desktop.env)
            found = subprocess.run(["/usr/bin/python3", str(HERE / "a11y.py"), title[7:]],
                                   env=desktop.env, capture_output=True, text=True, timeout=120)
            return {"screen_reader": found.stdout.strip(), "selection": select(screen)}
        finally:
            app.stop()
            registry.kill()


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("stacks", nargs="*", default=STACKS)
    parser.add_argument("--shots", type=Path)
    parser.add_argument("--one", help=argparse.SUPPRESS)
    args = parser.parse_args()
    if args.shots:
        args.shots.mkdir(parents=True, exist_ok=True)
    if args.one:
        print(args.one, json.dumps(check(args.one, args.shots)), flush=True)
        return
    for stack in args.stacks:
        command = ["dbus-run-session", "--", sys.executable, __file__, "--one", stack]
        if args.shots:
            command += ["--shots", str(args.shots)]
        # A session bus and a runtime directory of its own. Without the directory, the private
        # accessibility bus replaces the desktop's socket and breaks it.
        # Portals mount file systems in it, which are unmounted before it is removed.
        with tempfile.TemporaryDirectory(prefix="stress-a11y.",
                                         ignore_cleanup_errors=True) as runtime:
            subprocess.run(command, env={**os.environ, "XDG_RUNTIME_DIR": runtime,
                                         "GVFS_DISABLE_FUSE": "1"})
            for mounted in ("doc", "gvfs"):
                subprocess.run(["fusermount3", "-uz", f"{runtime}/{mounted}"],
                               stderr=subprocess.DEVNULL)


if __name__ == "__main__":
    main()
