//! 30 rows that change 30 times a second, under a text field and a button.

use std::time::Duration;

use rune::{El, TextEdit, TextStyle, Tx, col, el, row, text, text_input};
use serde_json::Value;

use crate::{State, c};

const TEXT: TextStyle = TextStyle::new(14.0, 400.0).lh(20.0);

pub struct Busy {
    names: Vec<String>,
    values: Vec<u64>,
    field: TextEdit,
    taps: u64,
    tick: u64,
}

impl Busy {
    pub fn new(json: &Value) -> Self {
        let names: Vec<String> = json["rows"]
            .as_array()
            .into_iter()
            .flatten()
            .map(|row| row["name"].as_str().unwrap_or_default().to_owned())
            .collect();
        let values = vec![0; names.len()];
        Self { names, values, field: TextEdit::new(""), taps: 0, tick: 0 }
    }
}

/// Applies every tick that is due, and asks to be woken for the next one.
pub fn poll(s: &mut State, now: f64, tx: &mut Tx) -> bool {
    let busy = &mut s.busy;
    if busy.names.is_empty() {
        return false;
    }
    let due = (now * 30.0) as u64;
    let changed = due > busy.tick;
    while busy.tick < due {
        busy.tick += 1;
        for k in 0..10 {
            let row = (busy.tick * 7 + k * 3) % 30;
            busy.values[row as usize] = busy.tick;
        }
    }
    tx.wake_after(Duration::from_secs_f64(((due + 1) as f64 / 30.0 - now).max(0.0)));
    changed
}

pub fn view(s: &State) -> El {
    let busy = &s.busy;
    let length = busy.field.text.chars().count();
    let bar = |key: &str, height: f32, fill: &str, label: String| {
        row()
            .key(key)
            .w_full()
            .h(height)
            .items_center()
            .px(12.0)
            .fill(c(fill))
            .child(text(label).font(TEXT).color(c("#ffffff")))
    };
    let field = text_input(&busy.field, TEXT)
        .key("field")
        .w_full()
        .h(56.0)
        .px(12.0)
        .fill(c("#ffee88"))
        .color(c("#1a1a1a"))
        .on_edit(|s: &mut State| &mut s.busy.field);
    let echo = bar("echo", 40.0, ["#884400", "#004488"][length % 2], format!("len {length}"));
    let button = bar(
        "button",
        56.0,
        ["#0088ff", "#00aa44"][(busy.taps % 2) as usize],
        format!("taps {}", busy.taps),
    )
    .role("button")
    .on_press(|s: &mut State, _: &mut Tx| s.busy.taps += 1);
    let mut screen = col().w_full().h_full().fill(c("#ffffff")).child(field).child(echo).child(button);
    for (i, (name, value)) in busy.names.iter().zip(&busy.values).enumerate() {
        screen = screen.child(
            row()
                .key(format!("row-{i}"))
                .w_full()
                .h(22.0)
                .px(12.0)
                .child(text(name.clone()).font(TEXT).color(c("#1a1a1a")))
                .child(el().grow(1.0))
                .child(text(value.to_string()).font(TEXT).color(c("#737373"))),
        );
    }
    screen
}
