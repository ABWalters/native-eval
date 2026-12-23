//! Colours from `spec/tokens.json` and type from `spec/tokens.md`. Colours are `rune::hex` strings (linear sRGB).

use std::sync::LazyLock;

use rune::{Color, TextStyle, hex};
use serde_json::Value;

pub fn c(s: &str) -> Color {
    hex(s).unwrap_or_else(|| panic!("bad colour {s}"))
}

/// Every token colour, built once per view.
pub struct Pal {
    pub bg: Color,
    pub fg: Color,
    pub fg2: Color,
    pub muted: Color,
    pub faint: Color,
    pub line: Color,
    pub line2: Color,
    pub surface: Color,
    pub track: Color,
    pub accent: Color,
    pub sel_bg: Color,
    pub add_bg: Color,
    pub del_bg: Color,
    pub add_fg: Color,
    pub del_fg: Color,
    pub btn: Color,
    pub white: Color,
    pub str_: Color,
    pub comment: Color,
    pub chip_bg: Color,
    pub chip_line: Color,
    pub chip_fg: Color,
}

pub fn pal() -> Pal {
    static TOKENS: LazyLock<Value> = LazyLock::new(|| {
        serde_json::from_str(include_str!("../../../spec/tokens.json")).expect("valid tokens.json")
    });
    let t = |name: &str| c(TOKENS["color"][name].as_str().unwrap_or_default());
    Pal {
        bg: t("bg"),
        fg: t("fg"),
        fg2: t("fg2"),
        muted: t("muted"),
        faint: t("faint"),
        line: t("line"),
        line2: t("line2"),
        surface: t("surface"),
        track: t("track"),
        accent: t("accent"),
        sel_bg: t("selBg"),
        add_bg: t("addBg"),
        del_bg: t("delBg"),
        add_fg: t("addFg"),
        del_fg: t("delFg"),
        btn: t("btn"),
        white: t("btnText"),
        str_: t("syntaxString"),
        comment: t("syntaxComment"),
        chip_bg: t("chipBg"),
        chip_line: t("chipLine"),
        chip_fg: t("chipFg"),
    }
}

/// Mono meta text: eyebrows, counts, `+14 −6`, line refs. Ligatures off.
pub const META: TextStyle = TextStyle::new(11.0, 400.0)
    .mono()
    .lh(14.0)
    .features("'calt' 0, 'liga' 0");
/// Diff code: 12.5 mono on 1.55 line height.
pub const CODE: TextStyle = TextStyle::new(12.5, 400.0)
    .mono()
    .lh(19.4)
    .features("'calt' 0, 'liga' 0");
/// PR title: 31 / 1.08, bold, tight.
pub const TITLE: TextStyle = TextStyle::new(31.0, 700.0).lh(33.5).tracking(-1.25);
/// Body text: 15 / 1.4.
pub const BODY: TextStyle = TextStyle::new(15.0, 400.0).lh(21.0);
/// UI text: 13, medium.
pub const UI: TextStyle = TextStyle::new(13.0, 500.0).lh(17.0);
/// File names: 13, medium.
pub const NAME: TextStyle = TextStyle::new(13.0, 500.0).lh(17.0);
/// Small: 12 / 1.3.
pub const SMALL: TextStyle = TextStyle::new(12.0, 400.0).lh(16.0);
/// Inbox eyebrow: mono 11 uppercase, letter spacing 0.08em.
pub const EYEBROW: TextStyle = TextStyle::new(11.0, 400.0).mono().lh(14.3).tracking(0.88);
/// Inbox heading: 40 / 1.02, bold, −0.035em.
pub const HEADING: TextStyle = TextStyle::new(40.0, 700.0).lh(40.8).tracking(-1.4);
/// Inbox row title: 19 / 1.3, semibold, −0.01em.
pub const ROW_TITLE: TextStyle = TextStyle::new(19.0, 600.0).lh(24.7).tracking(-0.19);
/// Inbox meta chip: mono 10.5.
pub const CHIP: TextStyle = TextStyle::new(10.5, 400.0).mono().lh(13.0);
