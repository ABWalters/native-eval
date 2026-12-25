//! The floating bottom pill (SPEC §4) and the Change | Ask toggle shared with the composer.

use rune::{El, Shadow, el, icon, row, text};

use crate::icons;
use crate::model::NoteKind;
use crate::state::State;
use crate::style::{self, Pal, c};

pub fn float_pill(s: &State, p: &Pal, width: f32, left: f32, top: f32) -> El {
    let inner = match s.selection {
        Some(_) => selected_pill(s, p),
        None => reading_pill(s, p),
    };
    el().absolute(left, top).child(
        row()
            .key("pill")
            .w(width)
            .h(52.0)
            .px(6.0)
            .gap(4.0)
            .center_y()
            .radius(26.0)
            .fill(p.white)
            .box_shadow(Shadow {
                x: 0.0,
                y: 8.0,
                blur: 28.0,
                spread: 0.0,
                color: c("#000000").alpha(0.12),
                inset: false,
            })
            .child(inner),
    )
}

fn reading_pill(s: &State, p: &Pal) -> El {
    let notes = s.pr().notes.len();
    let files = row()
        .key("pill-files")
        .h(40.0)
        .px(10.0)
        .radius(20.0)
        .center_y()
        .fill(p.track)
        .child(
            text(format!("Files {}/{}", s.viewed_count(), s.pr().files.len()))
                .font(style::META)
                .color(p.fg2),
        );
    let mut bar = row().grow(1.0).min_w(0.0).gap(4.0).center_y().child(files);
    bar = bar
        .child(plain_icon("pill-filter", &icons::FILTER, p))
        .child(plain_icon("pill-up", &icons::ARROW_UP, p))
        .child(plain_icon("pill-down", &icons::ARROW_DOWN, p));
    bar = bar.child(
        row()
            .key("pill-notes")
            .h(40.0)
            .px(4.0)
            .gap(4.0)
            .center_y()
            .child(icon(&icons::NOTE, 15.0).color(p.fg2))
            .child(
                text(notes.to_string())
                    .key("pill-notes-count")
                    .font(style::META)
                    .color(p.fg2),
            ),
    );
    if notes > 0 {
        bar.child(copy_button(s, p))
    } else {
        bar.child(
            row()
                .key("pill-note")
                .role("button")
                .label("Note")
                .aria_disabled(true)
                .h(40.0)
                .px(12.0)
                .gap(4.0)
                .radius(20.0)
                .center_y()
                .fill(p.track)
                .child(icon(&icons::PLUS, 13.0).color(p.faint))
                .child(text("Note").font(style::UI).color(p.faint)),
        )
    }
}

fn selected_pill(s: &State, p: &Pal) -> El {
    let label = s.selection_label().unwrap_or_default();
    let clear = el()
        .key("pill-clear")
        .role("button")
        .label("Clear selection")
        .focusable(true)
        .w(32.0)
        .h(32.0)
        .center()
        .radius(16.0)
        .on_press(|s: &mut State| s.clear_selection())
        .child(icon(&icons::CLOSE, 14.0).color(p.fg2));
    let selection = row()
        .h(40.0)
        .px(4.0)
        .gap(4.0)
        .center_y()
        .radius(20.0)
        .fill(p.track)
        .child(clear)
        .child(
            text(label)
                .key("selection-label")
                .font(style::UI)
                .color(p.fg),
        );
    row()
        .grow(1.0)
        .min_w(0.0)
        .gap(6.0)
        .center_y()
        .child(selection)
        .child(kind_toggle(s.kind, "pill-kind-change", "pill-kind-ask", p))
        .child(
            row()
                .key("pill-note")
                .role("button")
                .label("Add note")
                .focusable(true)
                .h(40.0)
                .px(12.0)
                .gap(4.0)
                .center_y()
                .radius(20.0)
                .fill(p.btn)
                .on_press(|s: &mut State| s.open_composer())
                .child(icon(&icons::PLUS, 13.0).color(p.white))
                .child(text("Note").font(style::UI).color(p.white)),
        )
}

fn copy_button(s: &State, p: &Pal) -> El {
    let label = if s.copied { "Copied" } else { "Copy" };
    row()
        .key("pill-copy")
        .role("button")
        .label(if s.copied { "Copied" } else { "Copy feedback" })
        .focusable(true)
        .h(40.0)
        .px(12.0)
        .gap(6.0)
        .center_y()
        .radius(20.0)
        .fill(p.btn)
        .on_press(|s: &mut State, tx: &mut rune::Tx| {
            let text = s.copy(tx.clock());
            tx.copy(text);
            tx.wake_after(std::time::Duration::from_secs(2));
        })
        .child(icon(&icons::COPY, 14.0).color(p.white))
        .child(text(label).font(style::UI).color(p.white))
}

fn plain_icon(key: &str, glyph: &'static rune::Icon, p: &Pal) -> El {
    el().key(key)
        .role("button")
        .label(key)
        .w(36.0)
        .h(40.0)
        .center()
        .child(icon(glyph, 16.0).color(p.fg2))
}

/// The Change | Ask toggle. Change is the default; the active segment is white with a shadow.
pub fn kind_toggle(kind: NoteKind, change_key: &str, ask_key: &str, p: &Pal) -> El {
    row()
        .h(34.0)
        .padding(3.0)
        .gap(2.0)
        .center_y()
        .radius(8.0)
        .fill(p.track)
        .child(toggle_segment(
            kind == NoteKind::Change,
            change_key,
            NoteKind::Change,
            &icons::PENCIL,
            "Change",
            p,
        ))
        .child(toggle_segment(
            kind == NoteKind::Ask,
            ask_key,
            NoteKind::Ask,
            &icons::HELP,
            "Ask",
            p,
        ))
}

fn toggle_segment(
    active: bool,
    key: &str,
    kind: NoteKind,
    glyph: &'static rune::Icon,
    word: &str,
    p: &Pal,
) -> El {
    let mut seg = row()
        .key(key)
        .role("button")
        .label(word)
        .focusable(true)
        .h(28.0)
        .px(10.0)
        .gap(5.0)
        .center_y()
        .radius(6.0)
        .on_press(move |s: &mut State| s.kind = kind)
        .child(icon(glyph, 13.0).color(if active { p.fg } else { p.muted }))
        .child(
            text(word)
                .font(style::UI)
                .color(if active { p.fg } else { p.muted }),
        );
    if active {
        seg = seg.fill(p.white).box_shadow(Shadow {
            x: 0.0,
            y: 1.0,
            blur: 2.0,
            spread: 0.0,
            color: c("#000000").alpha(0.08),
            inset: false,
        });
    }
    seg
}
