#!/usr/bin/python3
"""Prints whether any accessible object's name or text holds the argument (AT-SPI).

Run with the system Python, which has PyGObject, inside the private session bus of features.py.
"""
import sys

import gi

gi.require_version("Atspi", "2.0")
from gi.repository import Atspi  # noqa: E402


def walk(node, needle, seen):
    seen[0] += 1
    if seen[0] > 3000:
        return False
    try:
        text = node.get_name() or ""
        if iface := node.get_text_iface():
            text += Atspi.Text.get_text(iface, 0, -1)
        if needle in text:
            return True
        return any(walk(node.get_child_at_index(i), needle, seen)
                   for i in range(min(node.get_child_count(), 500)))
    except Exception:  # a node may go away while it is read
        return False


seen = [0]
found = walk(Atspi.get_desktop(0), sys.argv[1], seen)
print(f"{'found' if found else 'missing'} {seen[0]}")
