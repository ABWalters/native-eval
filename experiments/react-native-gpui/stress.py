#!/usr/bin/env python3
"""harness/stress/run.py for this build: the same compositor, input, timing and memory code.

usage: experiments/react-native-gpui/stress.py [--runs N] [--out FILE] [--scenario S]...

Build first: stage.sh list, diff and busy.
"""
import argparse
import json
import os
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parent.parent / "harness/stress"), str(HERE.parent.parent / "harness")]
import run  # noqa: E402

run.HERE = HERE  # run_once starts `HERE/stack.sh exec <stack> <scenario>`


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--scenario", action="append", choices=run.SCENARIOS)
    parser.add_argument("--runs", type=int, default=5)
    parser.add_argument("--out", type=Path)
    args = parser.parse_args()
    results = {}
    with run.base.Desktop() as desktop:
        for scenario in args.scenario or run.SCENARIOS:
            try:
                runs = [run.run_once(desktop, "gpui", scenario, False) for _ in range(args.runs)]
                result = {**run.merge(runs), "runs": runs}
            except Exception as error:  # report it and measure the rest
                result = {"error": str(error)}
            results[scenario] = result
            print(scenario, json.dumps({k: v for k, v in result.items() if k != "runs"}),
                  flush=True)
            if args.out:
                args.out.write_text(json.dumps(results, indent=2) + "\n")
    sys.exit(any("error" in r for r in results.values()))


if __name__ == "__main__":
    os.environ.setdefault("WLR_RENDERER", "vulkan")
    main()
