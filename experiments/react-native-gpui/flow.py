#!/usr/bin/env python3
"""Open a PR, type a note, copy it, go back. In a private headless sway; needs wtype and wl-paste.

usage: experiments/react-native-gpui/flow.py [--shots DIR]    (build first: stage.sh app)

Taps are at fixed positions in the 390x844 window. The clipboard is what is checked.
"""
import argparse
import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
sys.path[:0] = [str(ROOT / "harness"), str(ROOT / "harness/stress")]
import bench  # noqa: E402
from wayland import Client  # noqa: E402

NOTE = "Typed by the flow check: is this import needed? Üß"
ROW_12, LINE_1, PILL_NOTE, FIELD = (195, 200), (45, 391), (323, 801), (213, 497)
ADD, COPY, BACK = (320, 619), (278, 801), (33, 26)


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--shots", type=Path, help="save screenshots of each step here")
    args = parser.parse_args()
    with bench.Desktop() as desktop:
        client = Client(desktop.env)
        log = tempfile.TemporaryFile()
        process = subprocess.Popen([str(HERE / "stack.sh"), "exec", "gpui", "app"],
                                   env=desktop.env, stdout=log, stderr=log,
                                   start_new_session=True)

        def settle():
            time.sleep(1)

        def tap(point):
            client.move(*point)
            client.roundtrip()
            time.sleep(0.15)
            client.button(True)
            client.roundtrip()
            time.sleep(0.08)
            client.button(False)
            client.roundtrip()
            settle()

        def shot(name):
            path = (args.shots or desktop.dir) / f"{name}.png"
            path.parent.mkdir(parents=True, exist_ok=True)
            subprocess.run(["grim", str(path)], env=desktop.env, check=True)
            return path.read_bytes()

        try:
            time.sleep(3)
            inbox = shot("inbox")
            tap(ROW_12)
            shot("diff")
            tap(LINE_1)
            tap(PILL_NOTE)
            tap(FIELD)
            subprocess.run(["wtype", NOTE], env=desktop.env, check=True)
            settle()
            shot("typed")
            tap(ADD)
            tap(COPY)
            shot("copied")
            pasted = subprocess.run(["wl-paste"], env=desktop.env, capture_output=True,
                                    text=True, timeout=5).stdout
            expected = "1. [Change] src/retry.ts:L1 @1a2b3c4"
            ok = expected in pasted and NOTE in pasted
            print("PASS" if ok else "FAIL", "open a PR, type a note, copy it")
            tap(BACK)
            back = shot("back")
            print("PASS" if back == inbox else "FAIL", "back shows the same inbox")
            if not ok:
                print(repr(pasted))
            return 0 if ok and back == inbox else 1
        finally:
            app = bench.App.__new__(bench.App)  # only its way of stopping a process tree
            app.process = process
            app.stop()
            client.sock.close()


if __name__ == "__main__":
    os.environ.setdefault("WLR_RENDERER", "vulkan")
    sys.exit(main())
