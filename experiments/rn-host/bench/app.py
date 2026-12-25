#!/usr/bin/env python3
"""Drives the unedited PR app in the React Native host: open a pull request, write a note on two
lines of its diff, copy, and read the clipboard. Standard library only.

usage: experiments/rn-host/bench/app.py --shots DIR [--until STEP] [rune|blood ...]

Run build.sh and `bundle.sh app` first. Taps are at fixed points, the same for both libraries, so a
box in the wrong place fails the flow. The desktop session is not touched.
"""
import argparse
import os
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import drive  # noqa: E402  (puts the harness on the path)
import scenarios  # noqa: E402
from wayland import Client  # noqa: E402

# Linux key codes for what the note needs.
CODES = dict(zip("qwertyuiop", range(16, 26))) | dict(zip("asdfghjkl", range(30, 39)))
CODES |= dict(zip("zxcvbnm", range(44, 51))) | {" ": 57, "\n": 28}
NOTE = "use a constant\nand test it"
# What the clipboard holds after the flow: the new note on its two lines, then the app's own.
EXPECTED = ["1. [Change] src/retry.ts:L5-L6 @1a2b3c4", NOTE, "2. [Change] src/retry.ts:L6 @1a2b3c4"]

STEPS = [
    ("inbox", None),
    ("diff", ("tap", 195, 160)),
    ("selected", ("tap", 44, 549)),
    ("range", ("tap", 44, 571)),
    ("composer", ("tap", 324, 802)),
    ("scrolled", ("scroll", 200)),
    ("typed", ("type", 195, 555)),
    ("added", ("tap", 319, 694)),
    ("copied", ("tap", 275, 802)),
]


# How far each toolkit moves content for one unit of wheel input, as it does in its native app.
PX_PER_WHEEL_UNIT = {"rune": 12, "blood": 1}


def type_text(screen, text):
    for char in text:
        screen.client.key(CODES[char], True)
        screen.client.key(CODES[char], False)
        screen.sleep(0.05)


def run(desktop, library, steps, shots):
    client = Client(desktop.env)
    screen = scenarios.Screen(client)
    log = tempfile.TemporaryFile()
    env = {**desktop.env, "RNHOST_FONTS": str(drive.HOST / "fonts")}
    client.capture()
    screen.sleep(0.3)
    process = subprocess.Popen(drive.command(f"rn-{library}", "app"), env=env, stdout=log,
                               stderr=log, start_new_session=True)
    try:
        screen.sleep(3)
        for name, action in steps:
            if action and action[0] == "tap":
                screen.tap(*action[1:], settle=1.0)
            elif action and action[0] == "scroll":
                client.move(195, 420)
                client.wheel(action[1] / PX_PER_WHEEL_UNIT[library], False)
                screen.sleep(1.0)
            elif action and action[0] == "type":
                screen.tap(*action[1:], settle=0.5)
                type_text(screen, NOTE)
                screen.sleep(1.0)
            screen.sleep(0.2)
            drive.save(client.frame, shots / f"{library}-{name}.ppm")
            if process.poll() is not None:
                log.seek(0)
                raise RuntimeError(f"the app exited after {name}: "
                                   + log.read()[-800:].decode(errors="replace"))
        pasted = subprocess.run(["wl-paste", "--no-newline"], env=desktop.env, timeout=5,
                                capture_output=True, text=True)
        return pasted.stdout
    finally:
        process.kill()
        process.wait()
        client.sock.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("libraries", nargs="*", default=["rune", "blood"])
    parser.add_argument("--shots", type=Path, required=True)
    parser.add_argument("--until", help="stop after this step")
    args = parser.parse_args()
    args.shots.mkdir(parents=True, exist_ok=True)
    names = [name for name, _ in STEPS]
    steps = STEPS[:names.index(args.until) + 1] if args.until else STEPS
    with drive.base.Desktop() as desktop:
        failed = []
        for library in args.libraries:
            copied = run(desktop, library, steps, args.shots)
            print(f"== {library}\n{copied}")
            if not args.until and not all(part in copied for part in EXPECTED):
                failed.append(library)
    if failed:
        sys.exit(f"FAIL: the clipboard is not what the flow writes: {', '.join(failed)}")
    print("PASS" if not args.until else "")


if __name__ == "__main__":
    os.environ.setdefault("WLR_RENDERER", "vulkan")
    main()
