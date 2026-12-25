#!/usr/bin/env python3
"""usage: stage.py STAGE_DIR SCENARIO DATA_DIR - a one-screen Exact app for one scenario."""
import json
import shutil
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
INK = {"kw": "#7c3aed", "str": "#4f6f58", "num": "#737373", "com": "#a3a3a3", "": "#1a1a1a"}
FILL = {"add": "#e6f5e6", "del": "#fbe9e9", "ctx": "#ffffff"}


def records(scenario, data):
    """The data in the shape Contract declares: records only, each with a string key."""
    if scenario == "list":
        return [{"key": f"r{r['i']}", **{k: r[k] for k in ("colour", "title", "body", "height")}}
                for r in data]
    if scenario == "diff":
        return [{"key": f"r{l['i']}", "n": str(l["i"] + 1), "colour": l["colour"],
                 "fill": FILL[l["kind"]],
                 "spans": [{"k": k, "colour": INK[kind], "t": text}
                           for k, (kind, text) in enumerate(l["spans"])]}
                for l in data]
    return data["rows"]


def main(stage, scenario, data_dir):
    (stage / "generated").mkdir(parents=True, exist_ok=True)
    data = json.loads((data_dir / f"{scenario}.json").read_text())
    (stage / "generated" / "data.json").write_text(json.dumps(records(scenario, data)) + "\n")
    shutil.copy(HERE / f"{scenario}.contract", stage / "app.contract")
    manifest = json.loads((HERE.parent.parent / "exact" / "app.json").read_text())
    manifest.pop("grants", None)
    (stage / "app.json").write_text(json.dumps(manifest, indent=2) + "\n")


if __name__ == "__main__":
    main(Path(sys.argv[1]), sys.argv[2], Path(sys.argv[3]))
