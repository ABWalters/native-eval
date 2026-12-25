//! The three stress screens of `spec/stress.md` in Rune, chosen by `STRESS_SCENARIO`.
//!
//! The lists are Rune's own `virtual_rows`: it builds only the rows near the viewport.

#![forbid(unsafe_code)]

mod busy;
mod diff;
mod list;

use std::path::PathBuf;

use rune::{AppSpec, Color, Cx, El, ScrollSpec, Tx, col, el, hex, row, text};
use serde_json::Value;

pub struct State {
    scenario: String,
    pub data: Vec<Value>,
    pub busy: busy::Busy,
}

impl Default for State {
    fn default() -> Self {
        let scenario = std::env::var("STRESS_SCENARIO").unwrap_or_else(|_| "list".into());
        let dir = PathBuf::from(std::env::var_os("STRESS_DATA").expect("STRESS_DATA"));
        let file = std::fs::read(dir.join(format!("{scenario}.json"))).expect("data file");
        let mut json: Value = serde_json::from_slice(&file).expect("JSON");
        let busy = busy::Busy::new(&json);
        let data = match json.take() {
            Value::Array(rows) => rows,
            _ => Vec::new(),
        };
        Self { scenario, data, busy }
    }
}

pub fn c(value: &str) -> Color {
    hex(value).expect("colour")
}

/// The header with `End` above a virtual list of `len` rows.
pub fn long_list(len: usize, height: fn(&State, usize) -> f32, build: fn(&State, usize) -> El) -> El {
    let header = row().h(56.0).w_full().items_center().px(8.0).child(
        el()
            .key("end")
            .role("button")
            .w(80.0)
            .h(40.0)
            .fill(c("#ff8800"))
            .on_press(|_: &mut State, tx: &mut Tx| tx.scroll_to_bottom_instant("scroll"))
            .child(text("End").color(c("#000000"))),
    );
    let rows = col()
        .key("rows")
        .w_full()
        .growth(Default::default())
        .virtual_rows(len, 40.0, |_: &State, i| format!("r{i}").into(), build)
        .virtual_row_heights(height);
    let scroll = col()
        .key("scroll")
        .w_full()
        .grow(1.0)
        .scroll(ScrollSpec { stick_bottom: false })
        .child(rows);
    col().w_full().h_full().fill(c("#ffffff")).child(header).child(scroll)
}

fn view(s: &State, _: &mut Cx<State>) -> El {
    match s.scenario.as_str() {
        "list" => list::view(s),
        "diff" => diff::view(s),
        _ => busy::view(s),
    }
}

fn main() {
    rune::run(AppSpec::<State> {
        poll: Some(busy::poll),
        ..AppSpec::new("Stress", (390.0, 844.0), State::default, view)
    });
}
