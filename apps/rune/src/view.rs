//! Root view: the inbox, or the PR screen (top row, scrolling page, floating pill).

use rune::{Cx, El, ScrollSpec, Shadow, col, el, icon, row, text};

use crate::icons;
use crate::model::{PullFile, Screen, Tab};
use crate::state::State;
use crate::style::{self, Pal, pal};
use crate::view_diff::diff_body;
use crate::view_inbox::inbox_page;
use crate::view_pill::float_pill;

pub const PILL_W: f32 = 358.0;
const TOP_H: f32 = 52.0;

pub fn view(s: &State, cx: &mut Cx<State>) -> El {
    let p = pal();
    // All zero on desktop and web: the notch, home bar and on-screen keyboard of a phone.
    let [top, _, bottom, _] = cx.safe_area();
    let keyboard = cx.keyboard_inset();
    if s.screen == Screen::Inbox {
        return col()
            .w_full()
            .h_full()
            .pt(top)
            .fill(p.bg)
            .child(inbox_page(s, &p, bottom));
    }
    let (w, h) = cx.window_size();
    col()
        .w_full()
        .h_full()
        .fill(p.bg)
        .pb(keyboard)
        .child(el().w_full().h(top).fill(p.surface))
        .child(top_row(s, &p))
        .child(body(s, &p, w, h - top - keyboard, bottom_clearance(bottom, keyboard)))
        .child(copied_mirror(s))
}

/// The last Copy text, in the tree for tests and screen readers. Zero size and transparent.
fn copied_mirror(s: &State) -> El {
    text(s.copied_text.clone())
        .key("copied-text")
        .absolute(0.0, 0.0)
        .w(1.0)
        .h(1.0)
        .opacity(0.0)
}

fn top_row(s: &State, p: &Pal) -> El {
    row()
        .w_full()
        .h(TOP_H)
        .px(8.0)
        .gap(6.0)
        .center_y()
        .fill(p.surface)
        .child(icon_button("back", &icons::BACK, p).on_press(|s: &mut State| s.back()))
        .child(tab_pill(s, p))
        .child(icon_button("settings", &icons::SETTINGS, p))
}

fn icon_button(key: &str, glyph: &'static rune::Icon, p: &Pal) -> El {
    el().key(key)
        .role("button")
        .label(key)
        .focusable(true)
        .w(44.0)
        .h(44.0)
        .center()
        .radius(22.0)
        .child(icon(glyph, 18.0).color(p.fg2))
}

fn tab_pill(s: &State, p: &Pal) -> El {
    let count = |n: usize| n.to_string();
    let pr = s.pr();
    let changes = [
        ("tab-overview", Tab::Overview, &icons::DOC, None, "Overview"),
        (
            "tab-changes",
            Tab::Changes,
            &icons::LAYERS,
            Some(count(pr.cards.len())),
            "Changes",
        ),
        (
            "tab-artifacts",
            Tab::Artifacts,
            &icons::LAYERS,
            Some(count(pr.artifacts)),
            "Artifacts",
        ),
        (
            "tab-notes",
            Tab::Notes,
            &icons::NOTE,
            Some(count(pr.notes.len())),
            "Notes",
        ),
    ];
    let mut bar = row()
        .grow(1.0)
        .min_w(0.0)
        .h(36.0)
        .px(3.0)
        .gap(2.0)
        .center_y()
        .radius(18.0)
        .fill(p.track);
    for (key, tab, glyph, count, word) in changes {
        bar = bar.child(tab_segment(s.tab == tab, key, tab, glyph, count, word, p));
    }
    bar
}

#[allow(clippy::too_many_arguments)]
fn tab_segment(
    active: bool,
    key: &str,
    tab: Tab,
    glyph: &'static rune::Icon,
    count: Option<String>,
    word: &str,
    p: &Pal,
) -> El {
    let mut seg = row()
        .key(key)
        .role("tab")
        .label(word)
        .focusable(true)
        .h(30.0)
        .px(if active { 10.0 } else { 8.0 })
        .gap(5.0)
        .center()
        .radius(15.0)
        .on_press(move |s: &mut State| s.tab = tab);
    if active {
        seg = seg.grow(1.0).fill(p.white).box_shadow(Shadow {
            x: 0.0,
            y: 1.0,
            blur: 2.0,
            spread: 0.0,
            color: rune::hex("#000000").unwrap().alpha(0.08),
            inset: false,
        });
    }
    seg = seg.child(icon(glyph, 14.0).color(p.fg2));
    if active {
        seg = seg.child(text(word).font(style::UI).color(p.fg));
    }
    if let Some(n) = count {
        seg = seg.child(
            text(n)
                .font(style::META)
                .color(if active { p.fg } else { p.muted }),
        );
    }
    seg
}

/// With the keyboard up the page ends above it, so the home bar needs no room.
fn bottom_clearance(home_bar: f32, keyboard: f32) -> f32 {
    if keyboard > 0.0 { 0.0 } else { home_bar }
}

/// `h` is the height left for the top row and the page; `bottom` is the home bar to clear.
fn body(s: &State, p: &Pal, w: f32, h: f32, bottom: f32) -> El {
    let mut area = el().w_full().grow(1.0).min_h(0.0);
    if s.tab == Tab::Changes {
        let page = col()
            .key("page")
            .w_full()
            .h_full()
            .scroll(ScrollSpec::default())
            .child(changes_page(s, p).pb(104.0 + bottom));
        let pill_w = PILL_W.min(w - 32.0);
        let pill = float_pill(s, p, pill_w, (w - pill_w) / 2.0, h - TOP_H - 68.0 - bottom);
        area = area.child(page).child(pill);
    } else {
        area = area.child(placeholder(s.tab, p));
    }
    area
}

fn placeholder(tab: Tab, p: &Pal) -> El {
    let word = match tab {
        Tab::Overview => "Overview",
        Tab::Artifacts => "Artifacts",
        Tab::Notes => "Notes",
        Tab::Changes => "Changes",
    };
    col()
        .w_full()
        .padding(20.0)
        .child(text(word).font(style::UI).color(p.muted))
}

fn changes_page(s: &State, p: &Pal) -> El {
    let cards = col().w_full().gap(12.0);
    let cards = (0..s.pr().files.len()).fold(cards, |c, i| c.child(file_card(s, i, p)));
    col()
        .w_full()
        .px(20.0)
        .pt(12.0)
        .pb(104.0)
        .gap(20.0)
        .child(title_block(s, p))
        .child(cards)
}

fn title_block(s: &State, p: &Pal) -> El {
    let pr = s.pr();
    let eyebrow = format!("// #{} · {} · {}", pr.number, pr.author, pr.age);
    let branch = format!("{} → {}", pr.head_ref, pr.base_ref);
    let short_sha: String = pr.head_sha.chars().take(7).collect();
    let progress = format!(
        "{} of {} viewed · head {}",
        s.viewed_count(),
        pr.files.len(),
        short_sha
    );
    col()
        .w_full()
        .gap(6.0)
        .child(text(eyebrow).font(style::META).color(p.faint))
        .child(
            text(pr.title.clone())
                .font(style::TITLE)
                .color(p.fg)
                .wrap()
                .w_full(),
        )
        .child(text(branch).font(style::META).color(p.faint))
        .child(text(progress).font(style::META).color(p.muted))
        .child(
            col()
                .w_full()
                .gap(8.0)
                .mt(6.0)
                .child(
                    row()
                        .gap(8.0)
                        .child(outline_button("Collapse all", "collapse-all", true, p))
                        .child(outline_button("Expand all", "expand-all", false, p)),
                )
                .child(row().child(outline_button(
                    "Collapse viewed",
                    "collapse-viewed",
                    true,
                    p,
                ))),
        )
}

/// An outline button. The three in the title block do not act (SPEC §1).
fn outline_button(label: &str, key: &str, up: bool, p: &Pal) -> El {
    let mut chevron = icon(&icons::CHEVRON_DOWN, 13.0).color(p.fg2);
    if up {
        chevron = chevron.icon_rotation(std::f32::consts::PI);
    }
    row()
        .key(key)
        .role("button")
        .label(label)
        .h(40.0)
        .px(12.0)
        .gap(6.0)
        .center()
        .radius(6.0)
        .border(1.0, p.line)
        .child(chevron)
        .child(text(label).font(style::UI).color(p.fg2))
}

fn file_card(s: &State, i: usize, p: &Pal) -> El {
    let pr = s.pr();
    let card = pr.cards[i];
    let mut c = col()
        .key(format!("file-{i}"))
        .w_full()
        .radius(6.0)
        .border(1.0, p.line)
        .clip_rounded(6.0)
        .child(file_header(s, i, p));
    if !card.collapsed {
        c = c.child(if pr.diff_file() == Some(i) {
            diff_body(s, p)
        } else {
            placeholder_body(&pr.files[i], p)
        });
    }
    c
}

fn placeholder_body(file: &PullFile, p: &Pal) -> El {
    row()
        .w_full()
        .px(12.0)
        .py(10.0)
        .child(text(file.placeholder()).font(style::META).color(p.faint))
}

fn file_header(s: &State, i: usize, p: &Pal) -> El {
    let pr = s.pr();
    let f = &pr.files[i];
    let card = pr.cards[i];
    let notes_here = pr.notes.iter().filter(|n| n.path == f.path).count();
    let chevron = if card.collapsed {
        &icons::CHEVRON_RIGHT
    } else {
        &icons::CHEVRON_DOWN
    };
    let name_color = if card.collapsed && card.viewed {
        p.muted
    } else {
        p.fg
    };

    let toggle = row()
        .key(format!("file-{i}-collapse-toggle"))
        .role("button")
        .label(format!("Collapse {}", f.name))
        .focusable(true)
        .grow(1.0)
        .min_w(0.0)
        .h(40.0)
        .pl(10.0)
        .gap(8.0)
        .center_y()
        .on_press(move |s: &mut State| s.toggle_collapsed(i))
        .child(icon(chevron, 13.0).color(p.faint))
        .child(icon(&icons::FILE, 14.0).color(p.faint))
        .child(
            col()
                .min_w(0.0)
                .child(text(f.name.clone()).font(style::NAME).color(name_color))
                .child(text(f.folder.clone()).font(style::SMALL).color(p.faint)),
        );

    let mut header = row()
        .key(format!("file-{i}-header"))
        .w_full()
        .h(40.0)
        .fill(p.surface)
        .center_y()
        .child(toggle)
        .child(
            row()
                .gap(6.0)
                .pr(8.0)
                .child(
                    text(format!("+{}", f.additions))
                        .font(style::META)
                        .color(p.add_fg),
                )
                .child(
                    text(format!("−{}", f.deletions))
                        .font(style::META)
                        .color(p.del_fg),
                ),
        );
    if notes_here > 0 {
        header = header.child(
            row()
                .key(format!("file-{i}-notes"))
                .gap(2.0)
                .pr(8.0)
                .center_y()
                .child(icon(&icons::NOTE, 15.0).color(p.fg2))
                .child(
                    el().w(14.0).h(14.0).radius(7.0).fill(p.fg).center().child(
                        text(notes_here.to_string())
                            .font(style::META)
                            .color(p.white),
                    ),
                ),
        );
    }
    header
        .child(el().w(1.0).h(24.0).fill(p.line))
        .child(viewed_box(s, i, p))
}

fn viewed_box(s: &State, i: usize, p: &Pal) -> El {
    let viewed = s.pr().cards[i].viewed;
    let mut boxed = el()
        .size(16.0, 16.0)
        .radius(4.0)
        .border(1.0, if viewed { p.fg } else { p.faint })
        .center();
    if viewed {
        boxed = boxed
            .fill(p.fg)
            .child(icon(&icons::CHECK, 12.0).color(p.white));
    }
    row()
        .key(format!("file-{i}-viewed"))
        .role("checkbox")
        .label("Viewed")
        .checked(viewed)
        .focusable(true)
        .h(40.0)
        .w(92.0)
        .px(12.0)
        .gap(8.0)
        .center_y()
        .on_press(move |s: &mut State| s.toggle_viewed(i))
        .child(boxed)
        .child(text("Viewed").font(style::SMALL).color(p.fg2))
}
