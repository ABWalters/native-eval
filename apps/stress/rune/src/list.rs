//! 10,000 rows of mixed height.

use rune::{El, TextStyle, col, el, row, text};

use crate::{State, c, long_list};

const TEXT: TextStyle = TextStyle::new(14.0, 400.0).lh(18.0);

pub fn view(s: &State) -> El {
    long_list(s.data.len(), height, build)
}

fn height(s: &State, i: usize) -> f32 {
    s.data[i]["height"].as_f64().unwrap_or(40.0) as f32
}

fn build(s: &State, i: usize) -> El {
    let item = &s.data[i];
    let string = |v: &serde_json::Value| v.as_str().unwrap_or_default().to_owned();
    let mut lines = col().child(text(string(&item["title"])).font(TEXT).color(c("#1a1a1a")));
    for line in item["body"].as_array().into_iter().flatten() {
        lines = lines.child(text(string(line)).font(TEXT).color(c("#737373")));
    }
    let swatch = el().w(24.0).h(24.0).fill(c(&string(&item["colour"])));
    row()
        .w_full()
        .h(height(s, i))
        .px(8.0)
        .pt(8.0)
        .child(swatch)
        .child(el().w(8.0))
        .child(lines)
}
