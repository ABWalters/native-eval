//! Plain data shared by the state, the feedback formatter and the views.

use crate::data::Row;

/// Which side of the diff a row belongs to. Context and added rows are `Additions`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Side {
    Additions,
    Deletions,
}

impl Side {
    /// The side name used in test IDs such as `ln-additions-6`.
    pub fn key(self) -> &'static str {
        match self {
            Side::Additions => "additions",
            Side::Deletions => "deletions",
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum NoteKind {
    Change,
    Ask,
}

/// A review note on a range of diff lines.
#[derive(Clone, Debug, PartialEq)]
pub struct Note {
    pub path: String,
    pub side: Side,
    pub start: u32,
    pub end: u32,
    pub kind: NoteKind,
    pub quoted: String,
    pub body: String,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum Tab {
    Overview,
    #[default]
    Changes,
    Artifacts,
    Notes,
}

/// Which screen is showing: the PR inbox, or the diff screen of the open PR.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum Screen {
    #[default]
    Inbox,
    Diff,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct FileCard {
    pub viewed: bool,
    pub collapsed: bool,
}

/// One changed file of a PR. `rows` is empty when the file has no diff to show.
#[derive(Clone, Debug)]
pub struct PullFile {
    pub path: String,
    pub folder: String,
    pub name: String,
    pub additions: u32,
    pub deletions: u32,
    pub rows: Vec<Row>,
}

impl PullFile {
    /// The placeholder body of a file without a diff: `… N lines`.
    pub fn placeholder(&self) -> String {
        format!("… {} lines", self.additions + self.deletions)
    }
}

/// One pull request, with its own notes and file-card state. Nothing is shared between PRs.
#[derive(Clone, Debug)]
pub struct Pull {
    pub repo: String,
    pub number: u32,
    pub title: String,
    pub author: String,
    pub age: String,
    pub head_sha: String,
    pub head_ref: String,
    pub base_ref: String,
    pub artifacts: usize,
    pub files: Vec<PullFile>,
    pub notes: Vec<Note>,
    pub cards: Vec<FileCard>,
}

impl Pull {
    /// Index of the one file that shows a diff (the first file with rows), if any.
    pub fn diff_file(&self) -> Option<usize> {
        self.files.iter().position(|f| !f.rows.is_empty())
    }

    /// The diff rows of the file that shows a diff. Empty when no file has one.
    pub fn rows(&self) -> &[Row] {
        match self.diff_file() {
            Some(i) => &self.files[i].rows,
            None => &[],
        }
    }

    /// Path of the diff file. Notes made on the diff attach to it.
    pub fn diff_path(&self) -> &str {
        self.files
            .get(self.diff_file().unwrap_or(0))
            .map_or("", |f| f.path.as_str())
    }

    pub fn file_order(&self) -> Vec<&str> {
        self.files.iter().map(|f| f.path.as_str()).collect()
    }
}
