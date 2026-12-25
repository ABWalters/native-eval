//! The retained tree, the text fields' drafts and the lists' rows.
use std::collections::HashMap;

use rune::{TextEdit, Tx};

use crate::protocol::{Command, Node};
use crate::{send, trace};

#[derive(Default)]
pub struct Host {
    pub tree: Option<Node>,
    /// Each field's text, and the number of the last edit sent to React.
    pub fields: HashMap<u64, (TextEdit, u64)>,
    pub lists: HashMap<u64, List>,
}

#[derive(Default)]
pub struct List {
    pub heights: Vec<f32>,
    /// Where each row starts, and last of all where the content ends.
    pub tops: Vec<f32>,
    /// Changes when the heights do, so that Rune reads them again.
    pub version: u64,
    /// The rows React sent, from row `first` on.
    pub first: usize,
    pub rows: Vec<Node>,
    asked: (usize, usize),
}

impl Host {
    /// Applies one line from React; true when what is on screen may have changed.
    pub fn apply(&mut self, command: Command, tx: Option<&mut Tx>) -> bool {
        if let (Some(cmd), Some(id)) = (command.cmd.as_deref(), command.id) {
            if let Some(heights) = command.heights {
                let list = self.lists.entry(id).or_default();
                let mut top = 0.0;
                list.tops = std::iter::once(0.0)
                    .chain(heights.iter().map(|h| {
                        top += h;
                        top
                    }))
                    .collect();
                list.heights = heights;
                list.version += 1;
                list.asked = (0, 0);
                return true;
            }
            if cmd == "drop" {
                self.lists.remove(&id);
                return false;
            }
            if let (("scroll_to", Some(tx)), true) = ((cmd, tx), self.lists.contains_key(&id)) {
                match command.y {
                    Some(y) => tx.scroll_to_instant(format!("n{id}"), 0.0, y),
                    None => tx.scroll_to_bottom_instant(format!("n{id}")),
                }
            }
            return false;
        }
        let Some(mut tree) = command.tree else {
            return false;
        };
        self.adopt(&mut tree);
        self.tree = Some(tree);
        true
    }

    /// Moves list rows out of a new tree, and takes its field values unless they are stale.
    fn adopt(&mut self, node: &mut Node) {
        if node.kind == "text_input" {
            let value = node.props.value.clone().unwrap_or_default();
            let (edit, seq) = self.fields.entry(node.id).or_default();
            // React's value lags the keys: take it only once it has seen the last one.
            if node.props.ack_seq.unwrap_or(0) >= *seq && edit.text != value {
                *edit = TextEdit::new(value);
            }
        }
        // The rows first: they may hold fields or lists of their own.
        for child in &mut node.children {
            self.adopt(child);
        }
        if let Some(sent) = node.props.list {
            let list = self.lists.entry(node.id).or_default();
            list.first = sent.first;
            list.rows = std::mem::take(&mut node.children);
        }
    }

    /// The field's text changed: tell React.
    pub fn edited(&mut self, id: u64) {
        if let Some((edit, seq)) = self.fields.get_mut(&id) {
            *seq += 1;
            let value = serde_json::Value::from(edit.text.as_str());
            send(&format!(
                r#"{{"type":"input","id":{id},"value":{value},"seq":{seq}}}"#
            ));
        }
    }

    /// List `id` shows `height` points from `offset`: asks React for a screenful of rows either
    /// side once less than half a screenful is left on one side.
    pub fn scrolled(&mut self, id: u64, offset: f32, height: f32) {
        let Some(list) = self.lists.get_mut(&id) else {
            return;
        };
        let count = list.heights.len();
        let first = list
            .tops
            .partition_point(|&top| top <= offset)
            .saturating_sub(1);
        let end = list
            .tops
            .partition_point(|&top| top < offset + height)
            .min(count);
        let margin = end.saturating_sub(first) + 5;
        let have = list.first..list.first + list.rows.len();
        let low = first.saturating_sub(margin / 2);
        let high = (end + margin / 2).min(count);
        if low >= have.start && high <= have.end {
            return;
        }
        let want = (first.saturating_sub(margin), (end + margin).min(count));
        if want != list.asked {
            list.asked = want;
            trace("range", want.1 - want.0);
            let (first, last) = want;
            send(&format!(
                r#"{{"type":"range","id":{id},"first":{first},"last":{last}}}"#
            ));
        }
    }
}
