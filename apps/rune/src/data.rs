//! Made-up PR data (`spec/fixtures/inbox.json`) and the diff rows parsed from the patches.

use serde_json::Value;

use crate::model::{FileCard, Note, NoteKind, Pull, PullFile, Side};

/// The six made-up pull requests, newest first, shared with the other apps.
pub const INBOX: &str = include_str!("../../../spec/fixtures/inbox.json");

pub fn load_pulls() -> Vec<Pull> {
    parse_inbox(INBOX)
}

pub fn parse_inbox(text: &str) -> Vec<Pull> {
    let doc: Value = serde_json::from_str(text).expect("inbox.json is valid JSON");
    doc["pulls"]
        .as_array()
        .expect("inbox.json has a pulls array")
        .iter()
        .map(pull_from)
        .collect()
}

fn pull_from(v: &Value) -> Pull {
    let text = |key: &str| v[key].as_str().unwrap_or_default().to_string();
    let files: Vec<PullFile> = v["files"]
        .as_array()
        .map(|list| list.iter().map(file_from).collect())
        .unwrap_or_default();
    let number = v["number"].as_u64().unwrap_or(0) as u32;
    Pull {
        repo: text("repo"),
        number,
        title: text("title"),
        author: text("author"),
        age: text("age"),
        head_sha: text("headSha"),
        head_ref: text("headRef"),
        base_ref: text("baseRef"),
        artifacts: v["artifacts"].as_u64().unwrap_or(0) as usize,
        cards: vec![FileCard::default(); files.len()],
        files,
        notes: v["notes"].as_array().into_iter().flatten().map(note_from).collect(),
    }
}

fn file_from(v: &Value) -> PullFile {
    let path = v["path"].as_str().unwrap_or_default();
    let (folder, name) = path.rsplit_once('/').unwrap_or(("", path));
    let rows = v["patch"]
        .as_str()
        .map(parse_patch)
        .unwrap_or_default();
    PullFile {
        path: path.into(),
        folder: folder.into(),
        name: name.into(),
        additions: v["additions"].as_u64().unwrap_or(0) as u32,
        deletions: v["deletions"].as_u64().unwrap_or(0) as u32,
        rows,
    }
}

pub(crate) fn note_from(v: &Value) -> Note {
    let text = |key: &str| v[key].as_str().unwrap_or_default().to_string();
    let number = |key: &str| v[key].as_u64().unwrap_or(0) as u32;
    Note {
        path: text("path"),
        side: if v["side"] == "deletions" { Side::Deletions } else { Side::Additions },
        start: number("start"),
        end: number("end"),
        kind: if v["kind"] == "ask" { NoteKind::Ask } else { NoteKind::Change },
        quoted: text("quoted"),
        body: text("body"),
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RowKind {
    Context,
    Added,
    Removed,
}

/// One line of the diff. `number` is the new-side number, or the old-side number when removed.
#[derive(Clone, Debug, PartialEq)]
pub struct Row {
    pub kind: RowKind,
    pub side: Side,
    pub number: u32,
    pub code: String,
}

impl Row {
    /// The element key of this row's line number, such as `ln-additions-6`.
    pub fn key(&self) -> String {
        format!("ln-{}-{}", self.side.key(), self.number)
    }
}

/// Parses a one-hunk unified diff into rows. Lines before the first `@@` header are ignored.
pub fn parse_patch(patch: &str) -> Vec<Row> {
    let mut rows = Vec::new();
    let (mut old, mut new) = (0u32, 0u32);
    let mut in_hunk = false;
    for line in patch.lines() {
        if line.starts_with("@@") {
            let mut parts = line.split_whitespace().skip(1);
            old = start_of(parts.next().unwrap_or("-1"));
            new = start_of(parts.next().unwrap_or("+1"));
            in_hunk = true;
            continue;
        }
        if !in_hunk {
            continue;
        }
        let mut chars = line.chars();
        let (kind, code) = match chars.next() {
            Some('+') => (RowKind::Added, chars.as_str()),
            Some('-') => (RowKind::Removed, chars.as_str()),
            Some(' ') => (RowKind::Context, chars.as_str()),
            _ => (RowKind::Context, line),
        };
        let row = match kind {
            RowKind::Removed => {
                old += 1;
                Row {
                    kind,
                    side: Side::Deletions,
                    number: old - 1,
                    code: code.into(),
                }
            }
            RowKind::Added => {
                new += 1;
                Row {
                    kind,
                    side: Side::Additions,
                    number: new - 1,
                    code: code.into(),
                }
            }
            RowKind::Context => {
                old += 1;
                new += 1;
                Row {
                    kind,
                    side: Side::Additions,
                    number: new - 1,
                    code: code.into(),
                }
            }
        };
        rows.push(row);
    }
    rows
}

fn start_of(range: &str) -> u32 {
    range
        .trim_start_matches(['-', '+'])
        .split(',')
        .next()
        .and_then(|n| n.parse().ok())
        .unwrap_or(1)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn patch_has_25_rows_with_old_and_new_numbers() {
        let rows = load_pulls()[0].rows().to_vec();
        assert_eq!(rows.len(), 25);
        let removed = rows.iter().find(|r| r.kind == RowKind::Removed).unwrap();
        assert_eq!((removed.side, removed.number), (Side::Deletions, 4));
        let jitter = rows
            .iter()
            .find(|r| r.code.contains("const jitter"))
            .unwrap();
        assert_eq!(jitter.key(), "ln-additions-6");
        let ret = rows.iter().find(|r| r.code.contains("Math.min")).unwrap();
        assert_eq!(ret.key(), "ln-additions-7");
    }

    #[test]
    fn inbox_lists_six_pulls_in_fixture_order_with_one_diff_each_for_7_and_12() {
        let pulls = parse_inbox(INBOX);
        let numbers: Vec<u32> = pulls.iter().map(|p| p.number).collect();
        assert_eq!(numbers, [12, 7, 31, 108, 9, 54]);
        assert_eq!(pulls[0].rows().len(), 25);
        assert_eq!(pulls[1].rows().len(), 4);
        assert_eq!(pulls[1].files[0].path, "package.json");
        assert!(pulls[2].rows().is_empty());
        assert_eq!(pulls[0].files[1].placeholder(), "… 6 lines");
    }
}
