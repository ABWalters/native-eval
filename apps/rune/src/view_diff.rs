//! The diff body: line rows, the note cards under them, and the inline composer.

use rune::{El, col, el, icon, row, text, text_input};

use crate::data::{Row, RowKind};
use crate::highlight::{self, Palette};
use crate::icons;
use crate::model::{Note, NoteKind};
use crate::state::State;
use crate::style::{self, Pal, c};
use crate::view_pill::kind_toggle;

/// Width of the line-number gutter, including the 3 px edge bar.
const GUTTER: f32 = 43.0;

pub fn diff_body(s: &State, p: &Pal) -> El {
    let notes = s.sorted_notes();
    let composer_at = s.selection.map(|sel| sel.range().1).filter(|_| s.composing);
    let rows = s.rows();
    let hl = Palette {
        keyword: p.accent,
        string: p.str_,
        number: p.muted,
        comment: p.comment,
    };
    let mut body = col().w_full().fill(p.bg);
    for (idx, row_data) in rows.iter().enumerate() {
        body = body.child(line_row(s, idx, row_data, p, &hl)); // keyed by line in line_row
        for (n, note) in notes.iter().enumerate() {
            if s.note_row(note) == idx {
                body = body.child(note_card(n, note, p));
            }
        }
        if composer_at == Some(idx) {
            body = body.child(composer(s, p));
        }
    }
    body
}

fn line_row(s: &State, idx: usize, row_data: &Row, p: &Pal, hl: &Palette) -> El {
    let selected = s
        .selection
        .map(|sel| {
            let (lo, hi) = sel.range();
            (lo..=hi).contains(&idx)
        })
        .unwrap_or(false);
    let (bg, edge, num) = if selected {
        (p.sel_bg, p.accent, p.accent)
    } else {
        match row_data.kind {
            RowKind::Added => (p.add_bg, p.add_fg, p.add_fg),
            RowKind::Removed => (p.del_bg, p.del_fg, p.del_fg),
            RowKind::Context => (p.bg, p.bg, p.faint),
        }
    };
    let code_color = if row_data.kind == RowKind::Removed {
        p.muted
    } else {
        p.fg
    };
    let number = el()
        .key(row_data.key())
        .role("button")
        .label(format!("Line {}", row_data.number))
        .focusable(true)
        .w(GUTTER - 3.0)
        .h_full()
        .pr(17.0)
        .justify_end()
        .on_press(move |s: &mut State| s.tap_line(idx))
        .child(
            text(row_data.number.to_string())
                .font(style::CODE)
                .color(num),
        );
    let code = text(row_data.code.clone())
        .font(style::CODE)
        .color(code_color)
        .spans(highlight::spans(&row_data.code, hl))
        .wrap()
        .grow(1.0)
        .min_w(0.0)
        .min_h(19.4)
        .pr(12.0);
    row()
        .key(format!("line-{}", row_data.key()))
        .w_full()
        .fill(bg)
        .child(el().w(3.0).h_full().fill(edge))
        .child(number)
        .child(code)
}

fn note_card(n: usize, note: &Note, p: &Pal) -> El {
    let (word, glyph) = match note.kind {
        NoteKind::Change => ("Change", &icons::PENCIL),
        NoteKind::Ask => ("Ask", &icons::HELP),
    };
    row()
        .key(format!("note-row-{n}"))
        .w_full()
        .pl(GUTTER)
        .pr(12.0)
        .py(8.0)
        .child(
            col()
                .key(format!("note-{n}"))
                .w_full()
                .fill(p.surface)
                .radius(6.0)
                .padding(12.0)
                .gap(6.0)
                .child(
                    row()
                        .gap(6.0)
                        .center_y()
                        .child(icon(glyph, 13.0).color(p.fg2))
                        .child(text(word).font(style::UI).color(p.fg2))
                        .child(
                            text(State::span_label(note))
                                .font(style::META)
                                .color(p.faint),
                        ),
                )
                .child(
                    text(note.body.clone())
                        .font(style::BODY)
                        .color(p.fg)
                        .wrap()
                        .w_full(),
                )
                .child(text("Edit").font(style::SMALL).color(p.fg2)),
        )
}

fn composer(s: &State, p: &Pal) -> El {
    let Some(sel) = s.selection else { return el() };
    let (lo, hi) = sel.range();
    let first = s.rows()[lo].number;
    let last = s.rows()[hi].number;
    let eyebrow = if lo == hi {
        format!("// NOTE ON LINE {first}")
    } else {
        format!("// NOTE ON LINES {first}–{last}")
    };
    let empty = s.composer.text.trim().is_empty();
    let add = row()
        .key("composer-add")
        .role("button")
        .label("Add")
        .focusable(!empty)
        .h(44.0)
        .px(18.0)
        .radius(6.0)
        .center()
        .fill(if empty { c("#8e8e8e") } else { p.btn })
        .on_press(|s: &mut State| {
            s.add_note();
        })
        .child(text("Add").font(style::UI).color(p.white));
    let cancel = row()
        .key("composer-cancel")
        .role("button")
        .label("Cancel")
        .focusable(true)
        .h(44.0)
        .px(14.0)
        .center()
        .on_press(|s: &mut State| s.cancel_composer())
        .child(text("Cancel").font(style::UI).color(p.fg2));
    row()
        .key("composer-row")
        .w_full()
        .pl(GUTTER)
        .pr(12.0)
        .py(8.0)
        .child(
            col()
                .key("composer")
                .w_full()
                .fill(p.surface)
                .radius(6.0)
                .padding(12.0)
                .gap(10.0)
                .child(text(eyebrow).font(style::META).color(p.faint))
                .child(
                    text_input(&s.composer, style::BODY)
                        .key("composer-input")
                        .label("Note text")
                        .placeholder("Describe the change or ask a question", p.faint)
                        .color(p.fg)
                        .w_full()
                        .min_h(72.0)
                        .padding(10.0)
                        .radius(6.0)
                        .fill(p.white)
                        .border(1.0, p.line)
                        .return_inserts_newline(true)
                        .on_edit(|s: &mut State| &mut s.composer),
                )
                .child(kind_toggle(
                    s.kind,
                    "composer-kind-change",
                    "composer-kind-ask",
                    p,
                ))
                .child(
                    row()
                        .w_full()
                        .justify_end()
                        .gap(8.0)
                        .child(cancel)
                        .child(add),
                ),
        )
}
