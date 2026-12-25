#!/usr/bin/env python3
"""Writes the made-up data of the three stress scenarios. usage: gen.py OUT_DIR

Every stack reads these files, so they all draw the same rows. The output is the same on every
machine: the numbers come from a small fixed generator, not from `random`.
"""
import json
import sys
from pathlib import Path

LIST_ROWS, DIFF_LINES, BUSY_ROWS, BUSY_PER_TICK = 10_000, 20_000, 30, 10
WORDS = ("retry queue webhook delivery backoff limit worker cache parser token review "
         "branch signal frame layout cursor socket buffer index merge").split()
EXTRAS = ["café naïve", "👩‍💻 🚀 ✅", "日本語テキスト", "Ελληνικά", "مرحبا"]
KEYWORDS = {"const", "return", "if", "for", "await", "async", "export", "function", "new"}


class Random:
    def __init__(self, seed):
        self.state = seed

    def below(self, n):
        self.state = (self.state * 1103515245 + 12345) % 2**31
        return (self.state >> 8) % n

    def words(self, count):
        return " ".join(WORDS[self.below(len(WORDS))] for _ in range(count))


def swatch(index):
    """The colour that says which row this is: three base-30 digits, readable from a capture."""
    digits = (index // 900, index // 30 % 30, index % 30)
    return "#" + "".join(f"{8 + 8 * d:02x}" for d in digits)


def list_rows():
    random = Random(1)
    rows = []
    for index in range(LIST_ROWS):
        body = [random.words(3)[:34] for _ in range(random.below(4))]
        if body and index % 25 == 3:
            body[0] = EXTRAS[random.below(len(EXTRAS))]
        rows.append({
            "i": index, "colour": swatch(index), "title": f"#{index:05d} {random.words(2)}"[:30],
            "body": body, "height": 40 + 18 * len(body),
        })
    return rows


def code_line(random, index):
    """A line of made-up TypeScript as [kind, text] spans, at most 40 characters."""
    name, other = WORDS[random.below(len(WORDS))], WORDS[random.below(len(WORDS))]
    number = random.below(900)
    shapes = [
        [("kw", "const"), ("", f" {name} = {other}("), ("num", str(number)), ("", ");")],
        [("", "  "), ("kw", "if"), ("", f" ({name} > "), ("num", str(number)), ("", ") "),
         ("kw", "return"), ("", ";")],
        [("", "  "), ("kw", "await"), ("", f" {name}."), ("", f"{other}("),
         ("str", f'"{name}"'), ("", ");")],
        [("com", f"// {name} {other} {number}")],
        [("kw", "export"), ("", " "), ("kw", "function"), ("", f" {name}() {{")],
        [("", "}")],
    ]
    return shapes[random.below(len(shapes))]


def diff_lines():
    random = Random(2)
    lines = []
    for index in range(DIFF_LINES):
        roll = random.below(10)
        kind = "add" if roll < 2 else "del" if roll < 4 else "ctx"
        spans = [list(span) for span in code_line(random, index)]
        lines.append({"i": index, "colour": swatch(index), "kind": kind, "spans": spans})
    return lines


def busy():
    random = Random(3)
    return {
        "rows": [{"i": i, "name": f"{i:02d} {random.words(2)}"[:28]} for i in range(BUSY_ROWS)],
        "perTick": BUSY_PER_TICK, "hz": 30,
    }


def main(out):
    out.mkdir(parents=True, exist_ok=True)
    data = {"list": list_rows(), "diff": diff_lines(), "busy": busy()}
    for name, value in data.items():
        text = json.dumps(value, ensure_ascii=False, separators=(",", ":"))
        (out / f"{name}.json").write_text(text + "\n")
    # The same data as tab-separated lines, for a stack without a JSON reader.
    rows = ("\t".join([r["colour"], r["title"], *r["body"]]) for r in data["list"])
    (out / "list.tsv").write_text("\n".join(rows) + "\n")
    lines = ("\t".join([l["colour"], l["kind"], *(x for span in l["spans"] for x in span)])
             for l in data["diff"])
    (out / "diff.tsv").write_text("\n".join(lines) + "\n")
    (out / "busy.tsv").write_text("\n".join(r["name"] for r in data["busy"]["rows"]) + "\n")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(Path(sys.argv[1]))
