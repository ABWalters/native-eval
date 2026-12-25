//! What `renderer/` sends, one JSON object per line. Unknown keys are skipped.
use serde::Deserialize;

#[derive(Deserialize)]
pub struct Command {
    pub cmd: Option<String>,
    pub tree: Option<Node>,
    pub clipboard: Option<String>,
    pub id: Option<u64>,
    pub heights: Option<Vec<f32>>,
    pub y: Option<f32>,
}

#[derive(Deserialize)]
pub struct Node {
    pub id: u64,
    pub kind: String,
    pub props: Props,
    #[serde(default)]
    pub children: Vec<Node>,
}

#[derive(Deserialize, Default)]
#[serde(default)]
pub struct Props {
    pub w: Option<f32>,
    pub h: Option<f32>,
    pub w_full: bool,
    pub h_full: bool,
    pub w_frac: Option<f32>,
    pub min_w: Option<f32>,
    pub max_w: Option<f32>,
    pub min_h: Option<f32>,
    pub max_h: Option<f32>,
    pub grow: Option<f32>,
    pub shrink: Option<f32>,
    pub pad: Option<f32>,
    pub px: Option<f32>,
    pub py: Option<f32>,
    pub pt: Option<f32>,
    pub pr: Option<f32>,
    pub pb: Option<f32>,
    pub pl: Option<f32>,
    pub mt: Option<f32>,
    pub mr: Option<f32>,
    pub mb: Option<f32>,
    pub ml: Option<f32>,
    pub gap: Option<f32>,
    pub flex_wrap: bool,
    pub radius: Option<f32>,
    pub border_width: Option<f32>,
    pub border_color: Option<String>,
    pub border_top: Option<f32>,
    pub border_right: Option<f32>,
    pub border_bottom: Option<f32>,
    pub border_left: Option<f32>,
    pub border_top_color: Option<String>,
    pub border_right_color: Option<String>,
    pub border_bottom_color: Option<String>,
    pub border_left_color: Option<String>,
    pub fill: Option<String>,
    pub color: Option<String>,
    pub opacity: Option<f32>,
    pub font_size: Option<f32>,
    pub font_weight: Option<f32>,
    pub mono: bool,
    pub line_height: Option<f32>,
    pub tracking: Option<f32>,
    pub align_items: Option<String>,
    pub justify: Option<String>,
    pub text_align: Option<String>,
    pub text: Option<String>,
    pub spans: Vec<Span>,
    pub wrap_text: bool,
    pub truncate: bool,
    pub max_lines: Option<usize>,
    pub value: Option<String>,
    pub placeholder: Option<String>,
    pub ack_seq: Option<u64>,
    pub on_press: bool,
    pub scroll: Option<String>,
    pub absolute: Option<[f32; 2]>,
    pub role: Option<String>,
    pub label: Option<String>,
    pub test_id: Option<String>,
    pub list: Option<ListProps>,
}

#[derive(Deserialize)]
pub struct Span {
    pub text: String,
    pub color: Option<String>,
    pub fill: Option<String>,
}

/// A list node's rows: `children` start at row `first`.
#[derive(Deserialize, Clone, Copy)]
pub struct ListProps {
    pub first: usize,
}
