#!/usr/bin/env python3
"""Seconds from a one-line UI edit to a rebuilt Linux app: the inbox heading is changed and changed
back, four times over, and `harness/stack.sh build` is timed each time. Standard library only.

usage: harness/rebuild-time.py [stack ...]
"""
import statistics
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
REACT = "apps/react-native/src/screens/InboxScreen.tsx"
HEADING = {
    "react-native": REACT, "react-blood": REACT, "react-rune": REACT, "tauri": REACT,
    "exact": "apps/exact/app.contract", "rune": "apps/rune/src/view_inbox.rs",
    "blood": "apps/blood/view_inbox.blood",
}


def build(stack):
    start = time.monotonic()
    subprocess.run([str(ROOT / "harness/stack.sh"), "build", stack, "linux"],
                   check=True, capture_output=True)
    return time.monotonic() - start


for stack in sys.argv[1:] or HEADING:
    source = ROOT / HEADING[stack]
    original = source.read_text()
    assert "to read." in original, f"{source} has no heading to edit"
    edited = original.replace("to read.", "to read!")
    try:
        build(stack)
        times = []
        for text in (edited, original, edited, original):
            source.write_text(text)
            times.append(build(stack))
    finally:
        source.write_text(original)
    print(f"{stack}: median {statistics.median(times):.1f} s "
          f"(min {min(times):.1f}, max {max(times):.1f})", flush=True)
