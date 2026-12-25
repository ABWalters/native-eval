#!/usr/bin/env python3
"""usage: blood-wheel.py APPS_DIR - lets the staged React+Blood host report the plain wheel and scroll by the pixel.

Applied to the staged copy only: the real app has no use for it.
"""
import sys
from pathlib import Path


def replace(path, old, new):
    text = path.read_text()
    if new in text:
        return
    if old not in text:
        sys.exit(f"{path}: the host changed, update blood-wheel.py")
    path.write_text(text.replace(old, new, 1))


desktop = Path(sys.argv[1]) / "react-desktop"
host = desktop / "hosts/blood/main.blood"
replace(host, "        .Quit => cmds.quit()\n",
        """        .Wheel { dy } => {
            let out = std.bytes.Bytes.new()
            out.push_str("{\\"type\\":\\"wheel\\",\\"id\\":0,\\"dy\\":")
            out.push_str("${dy}")
            out.push_str("}\\n")
            if !send(out) { cmds.quit() }
        }
        .Quit => cmds.quit()
""")
replace(host, "            _ => .Pass\n",
        "            .Wheel { dy, .. } => .Send(Msg.Wheel { dy })\n            _ => .Pass\n")
replace(host.parent / "draw.blood", "Pan { by: i64 }", "Pan { by: i64 }, Wheel { dy: f32 }")
# The host clamps a negative pinned `top` to zero, which would scroll a row at a time and draw over
# the header. `ui`'s list places its rows at any pixel offset and clips them.
replace(host.parent / "draw.blood",
        "fn draw_pinned(mut v: ui.View<Msg>, n: Node, pin: Pin, c: Ctx) {\n",
        """fn draw_pinned(mut v: ui.View<Msg>, n: Node, pin: Pin, c: Ctx) {
    let top = pin.top ?? 0.0
    if top < 0.0 {
        let count = n.children.len()
        let at = ui.ListAt { first: 0u64, end: count, anchor: 0u64, top, sticky: Option.None, count }
        let group = v.open_list("scrolled", ui.Box { h: ui.Sizing.Fill }, at)
        draw_children(mut v, n, Ctx { in_row: false, ..c }, false)
        v.end(move group)
        return
    }
""")
replace(desktop / "renderer/main.tsx",
        '  if (event.type === "press") presses.get(event.id)?.();\n',
        '  if (event.type === "press") presses.get(event.id)?.();\n'
        '  if (event.type === "wheel")\n'
        '    (globalThis as { onWheel?: (dy: number) => void }).onWheel?.('
        '(event as unknown as { dy: number }).dy);\n')
