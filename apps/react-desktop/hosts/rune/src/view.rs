//! The tree as Rune elements. A `FlatList` node becomes Rune's `virtual_rows`.
use rune::{
    Color, Cx, El, ScrollSpec, Span, TextStyle, col, edit_access_opt, el, hex, rich, row, text,
    text_input,
};

use crate::protocol::{Node, Props};
use crate::send;
use crate::state::Host;

pub fn view(host: &Host, _: &mut Cx<Host>) -> El {
    match &host.tree {
        Some(tree) => node(host, tree),
        None => el(),
    }
}

fn color(value: &Option<String>) -> Option<Color> {
    value.as_deref().and_then(hex)
}

fn style(p: &Props) -> TextStyle {
    let size = p.font_size.filter(|&s| s > 0.0).unwrap_or(14.0);
    let weight = p.font_weight.filter(|&w| w > 0.0).unwrap_or(400.0);
    let mut style = TextStyle::new(size, weight);
    if p.mono {
        style = style.mono();
    }
    if let Some(height) = p.line_height.filter(|&h| h > 0.0) {
        style = style.lh(height);
    }
    if let Some(tracking) = p.tracking {
        style = style.tracking(tracking);
    }
    style
}

fn words(p: &Props) -> El {
    let content = p.text.clone().unwrap_or_default();
    // Nested `Text` in other colours: one element with a range for each.
    let coloured =
        !p.spans.is_empty() && p.spans.iter().map(|s| s.text.len()).sum::<usize>() == content.len();
    let mut out = if coloured {
        let mut at = 0;
        let spans = p.spans.iter().map(|s| {
            let span = Span::new(at, at + s.text.len());
            at += s.text.len();
            let span = color(&s.color).map_or(span.clone(), |c| span.color(c));
            Span {
                bg: color(&s.fill),
                ..span
            }
        });
        let spans = spans.collect();
        rich(content, spans).font(style(p))
    } else {
        text(content).font(style(p))
    };
    if p.wrap_text {
        out = out.wrap();
    }
    if p.truncate {
        out = out.truncate();
        if coloured {
            out = out.single_line();
        }
    }
    if let Some(lines) = p.max_lines {
        out = out.max_lines(lines);
    }
    out
}

fn field(node: &Node, host: &Host) -> El {
    let id = node.id;
    let p = &node.props;
    let empty = Default::default();
    let edit = host.fields.get(&id).map_or(&empty, |f| &f.0);
    let mut out = text_input(edit, style(p));
    if let Some(placeholder) = &p.placeholder {
        let ink = color(&p.color).unwrap_or(Color::WHITE).alpha(0.4);
        out = out.placeholder(placeholder.as_str(), ink);
    }
    out.on_edit_opt(edit_access_opt(move |s: &mut Host| {
        s.fields.get_mut(&id).map(|f| &mut f.0)
    }))
    .on_input_change(move |s: &mut Host, _| s.edited(id))
}

fn node(host: &Host, n: &Node) -> El {
    let p = &n.props;
    let mut out = match n.kind.as_str() {
        "row" => row(),
        "col" => col(),
        "text" => words(p),
        "text_input" => field(n, host),
        _ => el(),
    };
    out = out.key(format!("n{}", n.id));
    if matches!(n.kind.as_str(), "text" | "text_input") {
        if let Some(ink) = color(&p.color) {
            out = out.color(ink);
        }
        out = match p.text_align.as_deref() {
            Some("center") => out.align(rune::Align::Center),
            Some("end") => out.align(rune::Align::End),
            _ => out,
        };
    }
    out = behaviour(paint(layout(out, p), p), n);
    if p.list.is_some() {
        return list(host, out, n.id);
    }
    if !n.children.is_empty() {
        out = out.children(n.children.iter().map(|child| node(host, child)));
    }
    out
}

/// `out` scrolls, and builds only the rows that show.
fn list(host: &Host, out: El, id: u64) -> El {
    let Some(list) = host.lists.get(&id) else {
        return out;
    };
    let rows = col()
        .key(format!("rows{id}"))
        .w_full()
        .growth(Default::default())
        .virtual_rows(
            list.heights.len(),
            44.0,
            |_: &Host, i| format!("r{i}").into(),
            move |s: &Host, i| {
                let list = &s.lists[&id];
                let sent = i.checked_sub(list.first).and_then(|at| list.rows.get(at));
                // A row React has not sent yet is blank space of the right height.
                let row = sent.map_or_else(el, |row| node(s, row));
                col().w_full().h(list.heights[i]).child(row)
            },
        )
        .virtual_row_heights(move |s: &Host, i| s.lists[&id].heights[i])
        .virtual_row_heights_version(list.version);
    out.scroll(ScrollSpec {
        stick_bottom: false,
    })
    .on_scroll_offset_state(move |s: &mut Host, pos, tx| {
        s.scrolled(id, pos.offset[1], pos.viewport[1]);
        tx.live_only();
    })
    .child(rows)
}

macro_rules! apply {
    ($out:ident, $p:ident; $($field:ident => $method:ident),+ $(,)?) => {
        $(if let Some(value) = $p.$field { $out = $out.$method(value); })+
    };
}

fn layout(mut out: El, p: &Props) -> El {
    if p.w_full {
        out = out.w_full();
    } else if let Some(share) = p.w_frac {
        out = out.w_frac(share);
    } else if let Some(width) = p.w {
        out = out.w(width);
    }
    if p.h_full {
        out = out.h_full();
    } else if let Some(height) = p.h {
        out = out.h(height);
    }
    apply!(out, p; min_w => min_w, max_w => max_w, min_h => min_h, max_h => max_h, grow => grow,
        shrink => shrink_by, pad => padding, px => px, py => py, pt => pt, pr => pr, pb => pb,
        pl => pl, mt => mt, mr => mr, mb => mb, ml => ml, gap => gap);
    out = match p.align_items.as_deref() {
        Some("start") => out.items_start(),
        Some("center") => out.items_center(),
        Some("end") => out.items_end(),
        Some("stretch") => out.items_stretch(),
        Some("baseline") => out.items_baseline(),
        _ => out,
    };
    out = match p.justify.as_deref() {
        Some("center") => out.justify_center(),
        Some("end") => out.justify_end(),
        Some("between") => out.justify_between(),
        Some("around") => out.justify_around(),
        Some("evenly") => out.justify_evenly(),
        _ => out,
    };
    if p.flex_wrap {
        out = out.flex_wrap();
    }
    if let Some([left, top]) = p.absolute {
        out = out.absolute(left, top);
    }
    match p.scroll.as_deref() {
        Some("vertical") => out.scroll(ScrollSpec {
            stick_bottom: false,
        }),
        Some("horizontal") => out.scroll_x(),
        _ => out,
    }
}

fn paint(mut out: El, p: &Props) -> El {
    if let Some(fill) = color(&p.fill) {
        out = out.fill(fill);
    }
    apply!(out, p; radius => radius, opacity => opacity);
    if let (Some(width), Some(edge)) = (p.border_width.filter(|&w| w > 0.0), color(&p.border_color))
    {
        out = out.border(width, edge).border_layout();
    }
    // One-side borders. Rune draws all of a box's sides in one colour: the first given.
    let sides = [p.border_top, p.border_right, p.border_bottom, p.border_left];
    let edge = [
        &p.border_top_color,
        &p.border_right_color,
        &p.border_bottom_color,
        &p.border_left_color,
    ]
    .into_iter()
    .find_map(color);
    if let (true, Some(edge)) = (sides.iter().any(Option::is_some), edge) {
        out = out
            .border_sides(sides.map(Option::unwrap_or_default), edge)
            .border_layout();
    }
    out
}

const ROLES: [&str; 17] = [
    "alert", "group", "button", "text", "heading", "link", "switch", "checkbox", "radio", "list",
    "option", "tab", "tablist", "tabpanel", "dialog", "toolbar", "status",
];

fn behaviour(mut out: El, n: &Node) -> El {
    let id = n.id;
    let p = &n.props;
    if p.on_press {
        out = out.on_press(move |_: &mut Host, tx: &mut rune::Tx| {
            send(&format!(r#"{{"type":"press","id":{id}}}"#));
            tx.live_only();
        });
    }
    if let Some(label) = &p.label {
        out = out.label(label.as_str());
    }
    // Rune takes its own role names, which outlive the tree.
    if let Some(role) = p
        .role
        .as_deref()
        .and_then(|r| ROLES.iter().find(|&&known| known == r))
    {
        out = out.role(role);
    }
    if let Some(test_id) = &p.test_id {
        out = out.test_id(test_id.as_str());
    }
    out
}
