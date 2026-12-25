//! The host's ops (see `host/backend.h`), decoded into the nodes to draw.

use std::collections::HashMap;

pub const UNIT: f32 = 64.0;
pub const KIND_SCROLL: u32 = 2;

const CREATE: u32 = 1;
const DELETE: u32 = 2;
const INSERT: u32 = 3;
const REMOVE: u32 = 4;
const NODE: u32 = 5;
const TEXT: u32 = 6;
const INPUT: u32 = 7;
const SCROLL: u32 = 8;
const ROOT: u32 = 9;
const FOCUS: u32 = 10;
const CLEAR: u32 = 11;

pub const CLIP: u32 = 1;
pub const POINTER_NONE: u32 = 2;
pub const POINTER_BOX_NONE: u32 = 4;
pub const POINTER_BOX_ONLY: u32 = 8;
pub const HIDDEN: u32 = 16;

const RUN_WORDS: usize = 10;
const TEXT_HEADER_WORDS: usize = 8;

#[derive(Clone, Default)]
pub struct Boxed {
    pub x: f32,
    pub y: f32,
    pub w: f32,
    pub h: f32,
    pub flags: u32,
    pub fill: u32,
    pub opacity: f32,
    /// Top-left, top-right, bottom-right, bottom-left.
    pub radius: [f32; 4],
    /// Left, top, right, bottom.
    pub border: [f32; 4],
    pub border_colour: [u32; 4],
    pub shadow: u32,
    pub shadow_offset: [f32; 2],
    pub shadow_blur: f32,
}

#[derive(Clone)]
pub struct Run {
    pub colour: u32,
    pub fill: u32,
    pub size: f32,
    pub line_height: f32,
    pub spacing: f32,
    pub weight: f32,
    pub mono: bool,
    pub style: u32,
    /// Bytes of `Text::content`.
    pub start: usize,
    pub end: usize,
}

#[derive(Clone, Default)]
pub struct Text {
    pub align: u32,
    pub max_lines: u32,
    /// Left, top, right, bottom.
    pub inset: [f32; 4],
    pub content: String,
    pub runs: Vec<Run>,
}

#[derive(Clone, Default)]
pub struct Input {
    pub value: String,
    pub placeholder: String,
    pub placeholder_colour: u32,
    pub colour: u32,
    pub size: f32,
    pub weight: f32,
    pub mono: bool,
    pub multiline: bool,
    pub inset: [f32; 4],
    pub serial: u32,
}

#[derive(Default)]
pub struct Node {
    pub kind: u32,
    pub children: Vec<i32>,
    pub boxed: Boxed,
    pub text: Option<Text>,
    pub input: Option<Input>,
    pub scroll: [f32; 2],
}

#[derive(Default)]
pub struct Scene {
    pub nodes: HashMap<i32, Node>,
    pub root: i32,
    /// Focus changes to carry out: node and whether it takes or gives up the focus.
    pub focus: Vec<(i32, bool)>,
}

fn points(word: u32) -> f32 {
    word as i32 as f32 / UNIT
}

fn four(words: &[u32]) -> [f32; 4] {
    [points(words[0]), points(words[1]), points(words[2]), points(words[3])]
}

fn string(blob: &[u8], offset: u32, len: u32) -> &str {
    let bytes = blob.get(offset as usize..(offset + len) as usize).unwrap_or_default();
    std::str::from_utf8(bytes).unwrap_or_default()
}

/// A text block: the payload of a TEXT op after its tag, also what `measure` receives.
pub fn text_block(words: &[u32], blob: &[u8]) -> Text {
    let mut text = Text {
        align: words[0],
        max_lines: words[1],
        inset: four(&words[3..]),
        ..Text::default()
    };
    for run in words[TEXT_HEADER_WORDS..].chunks_exact(RUN_WORDS).take(words[7] as usize) {
        let start = text.content.len();
        text.content.push_str(string(blob, run[8], run[9]));
        text.runs.push(Run {
            colour: run[0],
            fill: run[1],
            size: points(run[2]),
            line_height: points(run[3]),
            spacing: points(run[4]),
            weight: run[5] as f32,
            mono: run[6] == 1,
            style: run[7],
            start,
            end: text.content.len(),
        });
    }
    text
}

impl Scene {
    fn node(&mut self, tag: u32) -> &mut Node {
        self.nodes.entry(tag as i32).or_default()
    }

    pub fn apply(&mut self, mut words: &[u32], blob: &[u8]) {
        while words.len() >= 2 {
            let (op, len) = (words[0], words[1] as usize);
            if len < 2 || len > words.len() {
                return;
            }
            let a = &words[2..len];
            words = &words[len..];
            match op {
                CREATE => *self.node(a[0]) = Node { kind: a[1], ..Node::default() },
                DELETE => {
                    self.nodes.remove(&(a[0] as i32));
                }
                INSERT => {
                    let (tag, index) = (a[1] as i32, a[2] as usize);
                    let children = &mut self.node(a[0]).children;
                    children.insert(index.min(children.len()), tag);
                }
                REMOVE => self.node(a[0]).children.retain(|tag| *tag != a[1] as i32),
                NODE => {
                    self.node(a[0]).boxed = Boxed {
                        x: points(a[1]),
                        y: points(a[2]),
                        w: points(a[3]),
                        h: points(a[4]),
                        flags: a[5],
                        fill: a[6],
                        opacity: a[7] as f32 / 1000.0,
                        radius: four(&a[8..]),
                        border: four(&a[12..]),
                        border_colour: [a[16], a[17], a[18], a[19]],
                        shadow: a[20],
                        shadow_offset: [points(a[21]), points(a[22])],
                        shadow_blur: points(a[23]),
                    }
                }
                TEXT => self.node(a[0]).text = Some(text_block(&a[1..], blob)),
                INPUT => {
                    self.node(a[0]).input = Some(Input {
                        value: string(blob, a[1], a[2]).to_owned(),
                        placeholder: string(blob, a[3], a[4]).to_owned(),
                        placeholder_colour: a[5],
                        colour: a[6],
                        size: points(a[7]),
                        weight: a[8] as f32,
                        mono: a[9] == 1,
                        multiline: a[10] & 1 != 0,
                        inset: four(&a[11..]),
                        serial: a[15],
                    })
                }
                SCROLL => self.node(a[0]).scroll = [points(a[1]), points(a[2])],
                ROOT => self.root = a[0] as i32,
                FOCUS => self.focus.push((a[0] as i32, a[1] != 0)),
                CLEAR => *self = Scene::default(),
                _ => {}
            }
        }
    }
}
