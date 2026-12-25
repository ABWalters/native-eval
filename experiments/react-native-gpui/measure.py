#!/usr/bin/env python3
"""harness/bench.py for this build: size, startup, memory and idle CPU of the PR review app.

usage: experiments/react-native-gpui/measure.py [--out FILE]    (build first: stage.sh app)
"""
import argparse
import json
import os
import shutil
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
sys.path[:0] = [str(ROOT / "harness")]
import bench  # noqa: E402

BUILD = bench.CACHE / "gpui/app/apps/react-native/desktop/build"
BINARY = bench.CACHE / "gpui/target-app/release/react-native-gpui-pocket-review"


def shipped_files(_stack):
    """The executable, its bytecode and assets, and the libraries that are not the system's."""
    files = [BINARY, BUILD / "index.hbc", *(p for p in (BUILD / "assets").rglob("*"))]
    listed = bench.subprocess.run(["ldd", str(BINARY)], text=True, capture_output=True).stdout
    for library in bench.re.findall(r"=> (/\S+)", listed):
        if not library.startswith(("/usr/", "/lib")):
            files.append(Path(library))
    return [f for f in files if f.is_file()]


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--out", type=Path)
    args = parser.parse_args()
    bench.shipped_files = shipped_files
    with tempfile.TemporaryDirectory(dir=bench.CACHE) as fake:
        # bench starts `ROOT/harness/stack.sh` and clicks with `ROOT/harness/tap.py`.
        harness = Path(fake) / "harness"
        harness.mkdir()
        (harness / "stack.sh").write_text(f'#!/bin/sh\nexec "{HERE}/stack.sh" exec gpui app\n')
        (harness / "stack.sh").chmod(0o755)
        shutil.copy(ROOT / "harness/tap.py", harness / "tap.py")
        bench.ROOT = Path(fake)
        options = argparse.Namespace(runs=30, memory_runs=5, idle_seconds=30)
        with bench.Desktop() as desktop:
            result = bench.measure(desktop, "gpui", options)
    print(json.dumps(result, indent=2))
    if args.out:
        args.out.write_text(json.dumps(result, indent=2) + "\n")


if __name__ == "__main__":
    os.environ.setdefault("WLR_RENDERER", "vulkan")
    main()
