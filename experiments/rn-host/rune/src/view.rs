//! The scene as Rune elements, and measuring its text with Rune's text system.

use std::cell::Cell;

use rune::text::{Span, add_static_font, with_families};
use rune::{Align, Color, El, Shadow, TextStyle, Tx, WheelEvent, el, rich, text_input};

use crate::scene::*;
use crate::{MONO, SANS, State, callbacks, edited, settle};

pub fn key(tag: i32) -> String {
    format!("n{tag}")
}

fn colour(argb: u32) -> Color {
    Color::srgba_u8((argb >> 16) as u8, (argb >> 8) as u8, argb as u8, (argb >> 24) as u8)
}

fn visible(argb: u32) -> bool {
    argb >> 24 != 0
}

fn style(run: &Run) -> TextStyle {
    let mut style = TextStyle::new(run.size, run.weight);
    if run.line_height > 0.0 {
        style = style.lh(run.line_height);
    }
    if run.spacing != 0.0 {
        style = style.tracking(run.spacing);
    }
    if run.mono {
        style = style.mono();
    }
    if run.style & 1 != 0 {
        style = style.italic();
    }
    style
}

/// The runs of a text as Rune's spans over its content.
fn spans(text: &Text) -> Vec<Span> {
    text.runs
        .iter()
        .map(|run| {
            let mut span = Span::new(run.start, run.end)
                .color(colour(run.colour))
                .weight(run.weight)
                .size(run.size);
            if run.mono {
                span = span.mono();
            }
            if run.style & 1 != 0 {
                span = span.italic();
            }
            if run.style & 2 != 0 {
                span = span.underline(colour(run.colour));
            }
            span
        })
        .collect()
}

/// The fonts and families for measuring on a thread other than the window's.
fn prepare_thread() {
    thread_local!(static READY: Cell<bool> = const { Cell::new(false) });
    static FONTS: std::sync::Once = std::sync::Once::new();
    FONTS.call_once(|| {
        for font in crate::fonts() {
            add_static_font(font);
        }
    });
    if !READY.replace(true) {
        std::mem::forget(with_families(SANS, MONO));
    }
}

pub fn measure(text: &Text, max: Option<f32>) -> (f32, f32) {
    let Some(first) = text.runs.first() else { return (0.0, 0.0) };
    prepare_thread();
    let (style, spans) = (style(first), spans(text));
    let one_line = text.max_lines == 1;
    let (w, h) = rune::text::measure(&text.content, &spans, style, max.filter(|_| !one_line));
    if one_line {
        return (max.map_or(w, |max| w.min(max)), h);
    }
    if text.max_lines > 1 {
        let lines = rune::text::measure_lines(&text.content, style, max).len() as u32;
        if lines > text.max_lines {
            return (w, h * text.max_lines as f32 / lines as f32);
        }
    }
    (w, h)
}

fn label(text: &Text, w: f32, h: f32) -> Option<El> {
    let first = text.runs.first()?;
    let [left, top, right, bottom] = text.inset;
    let mut label = rich(text.content.as_str(), spans(text))
        .font(style(first))
        .color(colour(first.colour))
        .absolute(left, top)
        // A measured width rounded to the pixel grid must not wrap the last word.
        .size((w - left - right).max(0.0) + 0.5, (h - top - bottom).max(0.0));
    if text.max_lines != 1 {
        label = label.wrap();
    }
    if text.max_lines > 0 {
        label = label.max_lines(text.max_lines as usize);
    }
    match text.align {
        1 => label = label.align(Align::Center),
        2 => label = label.align(Align::End),
        _ => {}
    }
    Some(label)
}

fn field(tag: i32, input: &Input, s: &State, w: f32, h: f32) -> Option<El> {
    let edit = &s.fields.get(&tag)?.edit;
    let mut font = TextStyle::new(input.size, input.weight);
    if input.mono {
        font = font.mono();
    }
    let [left, top, right, bottom] = input.inset;
    let mut field = text_input(edit, font)
        .key(key(tag))
        .color(colour(input.colour))
        .placeholder(input.placeholder.as_str(), colour(input.placeholder_colour))
        .absolute(0.0, 0.0)
        .size(w, h)
        .pl(left)
        .pt(top)
        .pr(right)
        .pb(bottom)
        .on_edit(move |s: &mut State| &mut s.fields.get_mut(&tag).expect("field").edit)
        .on_input_change(move |s: &mut State, tx: &mut Tx| {
            edited(s, tag);
            settle(s, tx);
        })
        .on_focus_change(move |s: &mut State, focused: bool, tx: &mut Tx| {
            let cb = callbacks();
            // SAFETY: the host's callback, on the drawing thread.
            unsafe { (cb.focus)(cb.ctx, tag, i32::from(focused)) };
            settle(s, tx);
        });
    field = if input.multiline {
        field.return_inserts_newline(true)
    } else {
        field.single_line().align_y(Align::Center)
    };
    Some(field)
}

/// Where a node is in the window, for the positions of its events.
#[derive(Clone, Copy)]
struct At {
    x: f32,
    y: f32,
}

/// What a node takes from the node above it.
#[derive(Clone, Copy, Default)]
struct Parent {
    /// Its border box in the window.
    at: [f32; 2],
    /// Its left and top border: Rune places children inside the border, React Native's frames
    /// start outside it.
    border: [f32; 2],
    scroll: [f32; 2],
    /// The part of the window a scroll view above shows: left, top, right, bottom.
    view: Option<[f32; 4]>,
}

fn node(scene: &Scene, s: &State, tag: i32, parent: Parent) -> Option<El> {
    let node = scene.nodes.get(&tag)?;
    let b = &node.boxed;
    if b.flags & HIDDEN != 0 {
        return None;
    }
    let at = At {
        x: parent.at[0] + b.x - parent.scroll[0],
        y: parent.at[1] + b.y - parent.scroll[1],
    };
    let x = b.x - parent.scroll[0] - parent.border[0];
    let y = b.y - parent.scroll[1] - parent.border[1];
    // Boxes a scroll view does not show are not built: the list keeps many screens mounted.
    if parent.view.is_some_and(|[left, top, right, bottom]| {
        b.h > 0.0
            && (at.x + b.w <= left || at.x >= right || at.y + b.h <= top || at.y >= bottom)
    }) {
        return None;
    }
    let mut element = el().key(key(tag)).size(b.w, b.h);
    element = element.absolute(x, y);
    if visible(b.fill) {
        element = element.fill(colour(b.fill));
    }
    if b.opacity < 1.0 {
        element = element.opacity(b.opacity);
    }
    if b.radius.iter().any(|r| *r > 0.0) {
        element = element.radius(b.radius[0]);
    }
    if b.flags & CLIP != 0 {
        element = element.clip_corners(b.radius);
    }
    let [left, top, right, bottom] = b.border;
    let mut sides = Vec::new();
    if b.border.iter().any(|w| *w > 0.0) {
        let widths = [top, right, bottom, left];
        let colours = [1, 2, 3, 0].map(|i| b.border_colour[i]);
        let drawn: Vec<u32> =
            (0..4).filter(|&i| widths[i] > 0.0).map(|i| colours[i]).collect();
        if drawn.windows(2).all(|pair| pair[0] == pair[1]) {
            element = element.border_sides(widths, colour(drawn[0]));
        } else {
            // Rune's border has one colour, so sides of different colours are boxes.
            let edges = [
                [0.0, 0.0, b.w, top],
                [b.w - right, 0.0, right, b.h],
                [0.0, b.h - bottom, b.w, bottom],
                [0.0, 0.0, left, b.h],
            ];
            for (edge, c) in edges.into_iter().zip(colours) {
                if edge[2] > 0.0 && edge[3] > 0.0 && visible(c) {
                    sides.push(
                        el().absolute(edge[0] - left, edge[1] - top)
                            .size(edge[2], edge[3])
                            .fill(colour(c)),
                    );
                }
            }
        }
    }
    if visible(b.shadow) {
        element = element.box_shadow(Shadow {
            x: b.shadow_offset[0],
            y: b.shadow_offset[1],
            blur: b.shadow_blur,
            spread: 0.0,
            color: colour(b.shadow),
            inset: false,
        });
    }
    if b.flags & POINTER_NONE != 0 {
        element = element.inert();
    } else if b.flags & POINTER_BOX_NONE == 0 && node.input.is_none() {
        let (cx, cy) = (at.x + b.w / 2.0, at.y + b.h / 2.0);
        // `on_pressing_change` only watches: `on_press` is what makes the element take presses.
        element = element.on_press(|_: &mut State, _: &mut Tx| {});
        element = element.on_pressing_change(move |s: &mut State, down: bool, tx: &mut Tx| {
            let cb = callbacks();
            let phase = if down { 0 } else { 1 };
            // SAFETY: the host's callback, on the drawing thread.
            unsafe { (cb.pointer)(cb.ctx, phase, tag, (cx * UNIT) as i32, (cy * UNIT) as i32) };
            settle(s, tx);
        });
    }
    for side in sides {
        element = element.child(side);
    }
    if let Some(text) = &node.text {
        element = element.children(label(text, b.w, b.h));
    }
    if let Some(input) = &node.input {
        element = element.children(field(tag, input, s, b.w, b.h));
    }
    let below = Parent {
        at: [at.x, at.y],
        border: [left, top],
        scroll: node.scroll,
        view: if node.kind == KIND_SCROLL {
            Some([at.x, at.y, at.x + b.w, at.y + b.h])
        } else {
            parent.view
        },
    };
    let box_only = b.flags & POINTER_BOX_ONLY != 0;
    for child in &node.children {
        if let Some(mut child) = self::node(scene, s, *child, below) {
            if box_only {
                child = child.inert();
            }
            element = element.child(child);
        }
    }
    Some(element)
}

pub fn build(scene: &Scene, s: &State) -> El {
    let root = node(scene, s, scene.root, Parent::default());
    el().w_full()
        .h_full()
        .on_wheel(|s: &mut State, e: WheelEvent, tx: &mut Tx| {
            let cb = callbacks();
            let units = |v: f32| (v * UNIT) as i32;
            // SAFETY: the host's callback, on the drawing thread. Rune's delta is how far the
            // content moves; the host's is how far the view moves along it.
            unsafe { (cb.wheel)(cb.ctx, units(e.x), units(e.y), units(-e.dx), units(-e.dy)) };
            settle(s, tx);
            true
        })
        .children(root)
}
