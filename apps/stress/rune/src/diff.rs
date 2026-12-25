//! 20,000 syntax-coloured lines.

use rune::{El, TextStyle, el, row, text};

use crate::{State, c, long_list};

const CODE: TextStyle = TextStyle::new(12.0, 400.0).mono().lh(19.0).features("'calt' 0, 'liga' 0");

pub fn view(s: &State) -> El {
    long_list(s.data.len(), |_, _| 19.0, build)
}

fn build(s: &State, i: usize) -> El {
    let line = &s.data[i];
    let background = match line["kind"].as_str() {
        Some("add") => "#e6f5e6",
        Some("del") => "#fbe9e9",
        _ => "#ffffff",
    };
    let bar = c(line["colour"].as_str().unwrap_or("#ffffff"));
    let mut code = row().pl(8.0);
    for span in line["spans"].as_array().into_iter().flatten() {
        let colour = match span[0].as_str() {
            Some("kw") => "#7c3aed",
            Some("str") => "#4f6f58",
            Some("num") => "#737373",
            Some("com") => "#a3a3a3",
            _ => "#1a1a1a",
        };
        let words = span[1].as_str().unwrap_or_default().to_owned();
        code = code.child(text(words).font(CODE).color(c(colour)));
    }
    row()
        .w_full()
        .h(19.0)
        .fill(c(background))
        .child(el().w(6.0).h_full().fill(bar))
        .child(text(format!("{:>5}", i + 1)).font(CODE).color(c("#a3a3a3")))
        .child(code)
}
