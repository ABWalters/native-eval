//! The PR inbox (spec/inbox.md §1): a header and one list of the open pull requests.

use rune::{El, ScrollSpec, col, el, row, text};

use crate::model::Pull;
use crate::state::State;
use crate::style::{self, Pal};

pub fn inbox_page(s: &State, p: &Pal, bottom: f32) -> El {
    col()
        .key("inbox")
        .w_full()
        .h_full()
        .fill(p.bg)
        .scroll(ScrollSpec::default())
        .child(
            col()
                .w_full()
                .px(12.0)
                .pt(24.0)
                .pb(48.0 + bottom)
                .gap(20.0)
                .child(header(s.pulls.len(), p))
                .child(if s.pulls.is_empty() {
                    text("No open pull requests.")
                        .key("inbox-empty")
                        .font(style::BODY)
                        .color(p.muted)
                } else {
                    list(s, p)
                }),
        )
}

fn header(count: usize, p: &Pal) -> El {
    col()
        .w_full()
        .gap(12.0)
        .child(text("// OPEN PULL REQUESTS").font(style::EYEBROW).color(p.muted))
        .child(
            text(format!("{count} to read."))
                .key("inbox-heading")
                .font(style::HEADING)
                .color(p.fg),
        )
}

fn list(s: &State, p: &Pal) -> El {
    let mut box_ = col()
        .key("pr-list")
        .w_full()
        .radius(8.0)
        .border(1.0, p.line)
        .clip_rounded(8.0);
    for (i, pull) in s.pulls.iter().enumerate() {
        if i > 0 {
            box_ = box_.child(el().w_full().h(1.0).fill(p.line2));
        }
        box_ = box_.child(pr_row(i, pull, p));
    }
    box_
}

fn pr_row(index: usize, pull: &Pull, p: &Pal) -> El {
    col()
        .key(format!("pr-row-{}", pull.number))
        .role("button")
        .label(format!("Open #{} {}", pull.number, pull.title))
        .focusable(true)
        .w_full()
        .min_h(56.0)
        .px(16.0)
        .pt(13.0)
        .pb(14.0)
        .gap(8.0)
        .on_press(move |s: &mut State| s.open(index))
        .child(
            text(format!("{} · #{}", pull.repo, pull.number))
                .font(style::META)
                .color(p.muted),
        )
        .child(
            text(pull.title.clone())
                .font(style::ROW_TITLE)
                .color(p.fg)
                .wrap()
                .w_full(),
        )
        .child(
            row()
                .gap(6.0)
                .child(chip(&pull.author, p))
                .child(chip(&pull.age, p)),
        )
}

fn chip(label: &str, p: &Pal) -> El {
    el().radius(4.0)
        .border(1.0, p.chip_line)
        .fill(p.chip_bg)
        .px(6.0)
        .py(2.0)
        .child(text(label.to_string()).font(style::CHIP).color(p.chip_fg))
}
