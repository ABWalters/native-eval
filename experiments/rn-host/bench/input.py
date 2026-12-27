#!/usr/bin/env python3
"""Types into and edits the two fields of bench/Input.tsx, and checks what React saw. Standard
library, wtype and wl-clipboard.

usage: experiments/rn-host/bench/input.py --shots DIR [rune|blood ...]

Run build.sh and `bundle.sh input` first. The desktop session is not touched.
"""
import argparse
import json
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

LINE, NOTE = (200, 58), (200, 120)
FOCUS, BLUR, CLEAR, REPORT = (40, 275), (40, 315), (40, 355), (45, 395)
FOCUS_LINE = (40, 435)


def run(desktop, library, shots):
    client = Client(desktop.env)
    screen = scenarios.Screen(client)
    log = tempfile.TemporaryFile()
    env = {**desktop.env, "RNHOST_FONTS": str(drive.HOST / "fonts")}
    client.capture()
    screen.sleep(0.3)
    process = subprocess.Popen(drive.command(f"rn-{library}", "input"), env=env, stdout=log,
                               stderr=log, start_new_session=True)
    failed = []

    def tap(point):
        screen.tap(*point, settle=0.6)

    def keys(*args):
        subprocess.run(["wtype", "-d", "20", *args], env=desktop.env, check=True, timeout=20)
        screen.sleep(0.5)

    def chord(mods, key):
        down = [a for mod in mods for a in ("-M", mod)]
        up = [a for mod in mods for a in ("-m", mod)]
        keys(*down, "-k", key, *up)

    def seen():
        tap(REPORT)
        pasted = subprocess.run(["wl-paste", "--no-newline"], env=desktop.env, timeout=5,
                                capture_output=True, text=True)
        return json.loads(pasted.stdout or "{}")

    def check(name, field, want):
        got = seen().get(field)
        drive.save(client.frame, shots / f"{library}-{name}.ppm")
        print(f"{'ok  ' if got == want else 'FAIL'} {library} {name}: {got!r}")
        if got != want:
            failed.append(name)

    try:
        screen.sleep(3)
        tap(LINE)
        keys("hello world")
        check("line-typed", "line", "hello world")
        tap(LINE)
        keys("-k", "End")
        chord(["ctrl"], "BackSpace")
        check("line-delete-word", "line", "hello ")
        tap(NOTE)
        keys("one two", "-k", "Return", "three four")
        check("note-typed", "note", "one two\nthree four")
        tap(NOTE)
        chord(["ctrl"], "a")
        keys("abc", "-k", "Return", "def", "-k", "Return", "ghi")
        check("note-select-all-replaces", "note", "abc\ndef\nghi")
        tap(FOCUS)
        keys("-k", "Up", "-k", "Home", "X", "-k", "End", "Y")
        check("note-arrows-home-end", "note", "abc\nXdefY\nghi")
        tap(FOCUS)
        keys("-k", "Left", "-k", "Left", "-k", "Delete", "-k", "BackSpace")
        check("note-delete-inside", "note", "abc\nXdY\nghi")
        tap(FOCUS)
        chord(["ctrl"], "z")
        check("note-undo", "note", "abc\nXdeY\nghi")
        tap(FOCUS)
        chord(["ctrl"], "a")
        chord(["ctrl"], "c")
        chord(["ctrl"], "End")
        chord(["ctrl"], "v")
        check("note-copy-paste", "note", "abc\nXdeY\nghiabc\nXdeY\nghi")
        tap(CLEAR)
        check("note-cleared-by-react", "note", "")
        tap(NOTE)
        keys("a#b")
        check("note-refused-character", "note", "ab")
        tap(FOCUS)
        chord(["shift"], "Left")
        keys("Z")
        check("note-shift-selects", "note", "aZ")
        tap(FOCUS)
        chord(["shift"], "Left")
        drive.save(client.frame, shots / f"{library}-selection.ppm")
        tap(BLUR)
        keys("q")
        check("note-blurred-takes-no-keys", "note", "aZ")
        # The mouse: a click places the caret, a drag and double and triple clicks select.
        tap(CLEAR)
        tap(NOTE)
        keys("alpha beta", "-k", "Return", "gamma delta")
        tap((29, 118))
        keys("[")
        check("mouse-click-places-caret", "note", "[alpha beta\ngamma delta")
        client.move(29, 137)
        screen.sleep(0.05)
        client.button(True)
        screen.sleep(0.1)
        client.move(370, 137)
        screen.sleep(0.1)
        client.button(False)
        screen.sleep(0.6)
        keys("G")
        check("mouse-drag-selects", "note", "[alpha beta\nG")
        tap(FOCUS)
        chord(["ctrl"], "a")
        keys("alpha beta", "-k", "Return", "gamma delta")
        screen.tap(45, 118, settle=0.05)
        screen.tap(45, 118, settle=0.6)
        drive.save(client.frame, shots / f"{library}-word.ppm")
        keys("W")
        check("mouse-double-click-word", "note", "W beta\ngamma delta")
        for settle in (0.05, 0.05, 0.6):
            screen.tap(60, 137, settle=settle)
        keys("T")
        check("mouse-triple-click-line", "note", "W beta\nT")
        # More lines than the field is high.
        tap(FOCUS)
        chord(["ctrl"], "a")
        for n in range(1, 10):
            keys(f"line {n}", "-k", "Return")
        keys("end")
        drive.save(client.frame, shots / f"{library}-overflow.ppm")
        # The field is scrolled: a click in its first row lands on the line shown there.
        chord(["ctrl"], "Home")
        chord(["ctrl"], "End")
        tap((29, 118))
        keys("+")
        lines = [f"line {n}" for n in range(1, 10)] + ["end"]
        lines[4] = "+" + lines[4]
        check("mouse-click-when-scrolled", "note", "\n".join(lines))
        tap(CLEAR)
        tap(NOTE)
        keys("é ß € 日本")
        check("note-non-ascii", "note", "é ß € 日本")
        tap(CLEAR)
        tap(NOTE)
        # Copied by another program.
        subprocess.run(["wl-copy", "from\nelsewhere"], env=desktop.env, check=True, timeout=5,
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        chord(["ctrl"], "v")
        check("note-paste-external", "note", "from\nelsewhere")
        tap(CLEAR)
        tap(LINE)
        keys("-k", "Tab", "tabbed")
        check("tab-to-note", "note", "tabbed")
        tap(FOCUS_LINE)
        chord(["ctrl"], "a")
        keys("from js")
        check("line-focused-by-react", "line", "from js")
        print("events:", seen().get("events"))
        if process.poll() is not None:
            log.seek(0)
            raise RuntimeError("the app exited: " + log.read()[-800:].decode(errors="replace"))
    finally:
        process.kill()
        process.wait()
        client.sock.close()
    return failed


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("libraries", nargs="*", default=["blood"])
    parser.add_argument("--shots", type=Path, required=True)
    args = parser.parse_args()
    args.shots.mkdir(parents=True, exist_ok=True)
    with drive.base.Desktop() as desktop:
        failed = [f"{lib} {name}" for lib in args.libraries
                  for name in run(desktop, lib, args.shots)]
    if failed:
        sys.exit("FAIL: " + ", ".join(failed))
    print("PASS")


if __name__ == "__main__":
    os.environ.setdefault("WLR_RENDERER", "vulkan")
    main()
