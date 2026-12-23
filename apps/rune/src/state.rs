//! App state and the transitions the taps run. Plain Rust, so the tests can drive it directly.

use rune::TextEdit;

use crate::data::{self, Row};
use crate::feedback::{self, FeedbackInput};
use crate::model::{Note, NoteKind, Pull, Screen, Side, Tab};

/// Two row indexes: the anchor (first tap) and the focus (last tap). Both are included.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Selection {
    pub anchor: usize,
    pub focus: usize,
}

impl Selection {
    /// The first and last row index, inclusive.
    pub fn range(&self) -> (usize, usize) {
        (self.anchor.min(self.focus), self.anchor.max(self.focus))
    }
}

pub struct State {
    pub screen: Screen,
    pub pulls: Vec<Pull>,
    /// Index into `pulls` of the PR on the diff screen.
    pub current: usize,
    pub tab: Tab,
    pub selection: Option<Selection>,
    pub composing: bool,
    pub composer: TextEdit,
    /// The kind chosen in the pill or the composer (they share it).
    pub kind: NoteKind,
    pub copied: bool,
    pub copied_until: f64,
    /// The last text Copy produced, mirrored into the `copied-text` element.
    pub copied_text: String,
}

impl Default for State {
    fn default() -> Self {
        Self {
            screen: Screen::Inbox,
            pulls: data::load_pulls(),
            current: 0,
            tab: Tab::Changes,
            selection: None,
            composing: false,
            composer: TextEdit::new(""),
            kind: NoteKind::Change,
            copied: false,
            copied_until: 0.0,
            copied_text: String::new(),
        }
    }
}

impl State {
    /// The PR on the diff screen.
    pub fn pr(&self) -> &Pull {
        &self.pulls[self.current]
    }

    fn pr_mut(&mut self) -> &mut Pull {
        &mut self.pulls[self.current]
    }

    /// The diff rows of the open PR (empty when it has no diff).
    pub fn rows(&self) -> &[Row] {
        self.pr().rows()
    }

    /// A tap on an inbox row: opens that PR's diff screen on the Changes tab.
    pub fn open(&mut self, index: usize) {
        self.current = index;
        self.screen = Screen::Diff;
        self.tab = Tab::Changes;
        self.clear_selection();
        self.copied = false;
    }

    /// The back arrow: returns to the inbox. Notes and file-card state stay with the PR.
    pub fn back(&mut self) {
        self.screen = Screen::Inbox;
        self.clear_selection();
    }

    /// A tap on a line number: select it, extend the range, or clear it when tapped inside.
    pub fn tap_line(&mut self, idx: usize) {
        self.composing = false;
        self.selection = match self.selection {
            None => Some(Selection {
                anchor: idx,
                focus: idx,
            }),
            Some(sel) => {
                let (lo, hi) = sel.range();
                if (lo..=hi).contains(&idx) {
                    None
                } else {
                    Some(Selection {
                        anchor: sel.anchor,
                        focus: idx,
                    })
                }
            }
        };
    }

    pub fn clear_selection(&mut self) {
        self.selection = None;
        self.composing = false;
    }

    /// `+ Note`: opens the composer under the selection. Does nothing without a selection.
    pub fn open_composer(&mut self) {
        if self.selection.is_some() {
            self.composing = true;
        }
    }

    /// Cancel in the composer, or `×` in the pill: drop the composer and the selection.
    pub fn cancel_composer(&mut self) {
        self.composer.replace_text("");
        self.clear_selection();
    }

    /// `Add`: saves the typed text as a note on the selected lines. Returns false if the text
    /// is empty or nothing is selected.
    pub fn add_note(&mut self) -> bool {
        let body = self.composer.text.trim().to_string();
        let Some(sel) = self.selection else {
            return false;
        };
        if body.is_empty() || !self.composing {
            return false;
        }
        let (lo, hi) = sel.range();
        let note = self.note_for_rows(lo, hi, body);
        self.pr_mut().notes.push(note);
        self.cancel_composer();
        true
    }

    fn note_for_rows(&self, lo: usize, hi: usize, body: String) -> Note {
        let rows = &self.rows()[lo..=hi];
        let side = if rows.iter().all(|r| r.kind == data::RowKind::Removed) {
            Side::Deletions
        } else {
            Side::Additions
        };
        let numbers: Vec<u32> = rows
            .iter()
            .filter(|r| r.side == side)
            .map(|r| r.number)
            .collect();
        Note {
            path: self.pr().diff_path().into(),
            side,
            start: *numbers.iter().min().unwrap_or(&0),
            end: *numbers.iter().max().unwrap_or(&0),
            kind: self.kind,
            quoted: rows
                .iter()
                .map(|r| r.code.as_str())
                .collect::<Vec<_>>()
                .join("\n"),
            body,
        }
    }

    pub fn toggle_viewed(&mut self, card: usize) {
        let c = &mut self.pr_mut().cards[card];
        c.viewed = !c.viewed;
        c.collapsed = c.viewed;
    }

    pub fn toggle_collapsed(&mut self, card: usize) {
        let c = &mut self.pr_mut().cards[card];
        c.collapsed = !c.collapsed;
    }

    pub fn viewed_count(&self) -> usize {
        self.pr().cards.iter().filter(|c| c.viewed).count()
    }

    /// Notes in display order: by file, then by first line.
    pub fn sorted_notes(&self) -> Vec<&Note> {
        let pr = self.pr();
        let mut notes: Vec<&Note> = pr.notes.iter().collect();
        notes.sort_by_key(|n| (file_index(&pr.file_order(), &n.path), n.start));
        notes
    }

    /// Index of the diff row a note is shown under: its last line.
    pub fn note_row(&self, note: &Note) -> usize {
        let rows = self.rows();
        rows.iter()
            .position(|r| r.side == note.side && r.number == note.end)
            .unwrap_or(rows.len().saturating_sub(1))
    }

    /// Runs Copy: builds the feedback text for the open PR, remembers it, and starts the 2 s
    /// `Copied` state.
    pub fn copy(&mut self, now: f64) -> String {
        let pr = self.pr();
        let text = feedback::build_feedback(&FeedbackInput {
            repo: &pr.repo,
            number: pr.number,
            title: &pr.title,
            head_sha: &pr.head_sha,
            head_ref: &pr.head_ref,
            base_ref: &pr.base_ref,
            file_order: &pr.file_order(),
            notes: &pr.notes,
        });
        self.copied_text = text.clone();
        self.copied = true;
        self.copied_until = now + 2.0;
        text
    }

    /// Ends the `Copied` label once its 2 s are up. Returns true when something changed.
    pub fn expire_copied(&mut self, now: f64) -> bool {
        if self.copied && now >= self.copied_until {
            self.copied = false;
            return true;
        }
        false
    }

    /// `L6` or `L7-L8`, as shown on a note.
    pub fn span_label(note: &Note) -> String {
        if note.start == note.end {
            format!("L{}", note.start)
        } else {
            format!("L{}-L{}", note.start, note.end)
        }
    }

    /// The label on the selection: `12` for one row, `7–8` for a range.
    pub fn selection_label(&self) -> Option<String> {
        let (lo, hi) = self.selection?.range();
        let rows = self.rows();
        let (first, last) = (rows[lo].number, rows[hi].number);
        Some(if lo == hi {
            first.to_string()
        } else {
            format!("{first}–{last}")
        })
    }
}

fn file_index(order: &[&str], path: &str) -> usize {
    order.iter().position(|p| *p == path).unwrap_or(usize::MAX)
}
