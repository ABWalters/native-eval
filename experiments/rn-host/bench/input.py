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
SECRET, CAPPED, TURNED, TALL, LOCK = (200, 478), (200, 528), (200, 590), (40, 655), (40, 695)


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
        keys("pass word")
        check("secret-autofocused", "secret", "pass word")
        tap(SECRET)
        chord(["ctrl"], "a")
        subprocess.run(["wl-copy", "kept"], env=desktop.env, check=True, timeout=5,
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        chord(["ctrl"], "c")
        chord(["ctrl"], "End")
        chord(["ctrl"], "v")
        keys("!")
        check("secret-not-copied", "secret", "pass wordkept!")
        tap(SECRET)
        keys("-k", "Return")
        got = seen()["events"]
        print(f"{'ok  ' if got[-2:] == ['submit secret', 'blur secret'] else 'FAIL'} "
              f"{library} secret-submits-and-blurs: {got[-2:]}")
        if got[-2:] != ["submit secret", "blur secret"]:
            failed.append("secret-submit")
        tap(CAPPED)
        keys("abcdefg")
        check("max-length", "capped", "abcde")
        tap(CAPPED)
        keys("-k", "Home", "-k", "Right", "-k", "Delete", "XYZ")
        check("max-length-inside", "capped", "aXcde")
        tap(CAPPED)
        keys("-k", "Return")
        got = seen()["events"].count("submit capped")
        print(f"{'ok  ' if got == 1 else 'FAIL'} {library} submit-single: {got}")
        if got != 1:
            failed.append("submit-single")
        tap(TURNED)
        keys("keep")
        # Locked, the library draws the field; unlocked, Blood does, and nothing may stay behind.
        tap(LOCK)
        tap(LOCK)
        tap(TURNED)
        chord(["ctrl"], "a")
        keys("-k", "Delete")
        tap(LINE)
        check("unlocked-emptied", "turned", "")
        data = (shots / f"{library}-unlocked-emptied.ppm").read_bytes()
        header, pixels = data.split(b"\n", 1)
        width = int(header.split()[1])
        colours = {pixels[3 * (y * width + x):3 * (y * width + x) + 3]
                   for y in range(564, 616) for x in range(24, 366)}
        print(f"{'ok  ' if len(colours) == 1 else 'FAIL'} {library} unlocked-blank: {len(colours)}")
        if len(colours) != 1:
            failed.append("unlocked-blank")
        tap(TURNED)
        keys("keep")
        tap(TALL)
        tap(TURNED)
        chord(["ctrl"], "End")
        keys("!", "-k", "Return", "more")
        check("turned-multiline", "turned", "keep!\nmore")
        tap(TURNED)
        tap(LOCK)
        tap(TURNED)
        keys("no")
        check("locked-takes-no-keys", "turned", "keep!\nmore")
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
        # Control+Home and Control+End go to the ends of the text from a line inside it.
        tap(CLEAR)
        tap(NOTE)
        keys("abc", "-k", "Return", "def", "-k", "Return", "ghi", "-k", "Up")
        chord(["ctrl"], "Home")
        keys("^", "-k", "Down")
        chord(["ctrl"], "End")
        keys("$")
        check("control-home-end", "note", "^abc\ndef\nghi$")
        tap(NOTE)
        chord(["ctrl"], "End")
        keys("-k", "Up")
        chord(["ctrl", "shift"], "Home")
        keys("S")
        got = seen()["note"]
        ok = got.startswith("S") and got.endswith("ghi$") and "abc" not in got
        print(f"{'ok  ' if ok else 'FAIL'} {library} control-shift-home: {got!r}")
        if not ok:
            failed.append("control-shift-home")
        tap(NOTE)
        chord(["ctrl"], "Home")
        keys("-k", "Down")
        chord(["ctrl", "shift"], "End")
        keys("E")
        got = seen()["note"]
        ok = got.startswith("S") and got.endswith("E") and "ghi" not in got
        print(f"{'ok  ' if ok else 'FAIL'} {library} control-shift-end: {got!r}")
        if not ok:
            failed.append("control-shift-end")
        # The same text again in place of the selection: the caret goes after it.
        tap(CLEAR)
        tap(NOTE)
        keys("a")
        chord(["ctrl"], "a")
        keys("ab")
        check("same-text-typed", "note", "ab")
        tap(FOCUS)
        chord(["ctrl"], "a")
        chord(["ctrl"], "c")
        chord(["ctrl"], "v")
        keys("!")
        check("same-text-pasted", "note", "ab!")
        # A held pointer that trembles keeps the word; a drag grows by words.
        for name, to, want in (("trembling", (47, 119), "Q beta gamma"),
                               ("word-drag", (90, 118), "Q gamma")):
            tap(CLEAR)
            tap(NOTE)
            keys("alpha beta gamma")
            screen.tap(45, 118, settle=0.05)
            client.move(45, 118)
            client.button(True)
            screen.sleep(0.1)
            client.move(*to)
            screen.sleep(0.1)
            client.button(False)
            screen.sleep(0.6)
            keys("Q")
            check(f"mouse-{name}", "note", want)
        # A word wider than the field wraps.
        tap(CLEAR)
        tap(NOTE)
        word = "abcdefghij" * 9
        keys(word)
        drive.save(client.frame, shots / f"{library}-long-word.ppm")
        keys("-k", "Home", "^", "-k", "Up", "-k", "End", "$")
        got = seen()["note"]
        # End of the line above is where the last line starts.
        ok = "$^" in got or "^$" in got
        ok = ok and got.replace("$", "").replace("^", "") == word
        print(f"{'ok  ' if ok else 'FAIL'} {library} long-word-lines: {got!r}")
        if not ok:
            failed.append("long-word")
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
        # A password longer than its field slides to keep the caret in view.
        tap(SECRET)
        chord(["ctrl"], "a")
        keys("x" * 60)
        drive.save(client.frame, shots / f"{library}-long-secret.ppm")
        check("long-secret", "secret", "x" * 60)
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
