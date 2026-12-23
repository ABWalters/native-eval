//! In-process tests: they drive the real view through `Runtime` (taps, keys, wheel), so they run
//! headless with no window. Run with `just test rune linux`.

use rune::{Env, Key, KeyEvent, Mods, Runtime};

use crate::feedback::{self, FeedbackInput};
use crate::model::{NoteKind, Screen, Tab};
use crate::state::State;
use crate::view::view;

/// The inbox, with the app's real data.
fn inbox() -> Runtime<State> {
    let mut rt = Runtime::new(State::default(), view, (390.0, 844.0), Env::new(false, 1.0));
    rt.frame(0.0);
    rt
}

/// The diff screen of PR #12. Older tests start here: the app opens on the inbox.
fn runtime() -> Runtime<State> {
    let mut rt = inbox();
    tap(&mut rt, "pr-row-12");
    rt
}

fn tap(rt: &mut Runtime<State>, key: &str) {
    rt.click(key);
    rt.frame(1.0 / 60.0);
}

fn type_text(rt: &mut Runtime<State>, text: &str) {
    for ch in text.chars() {
        rt.key(KeyEvent {
            key: Key::Text(ch.to_string()),
            mods: Mods::default(),
        });
    }
    rt.frame(1.0 / 60.0);
}

/// Scrolls the page down by 230 points, as the reference frames 04 and 05 do.
fn scroll_page(rt: &mut Runtime<State>) {
    rt.wheel(195.0, 400.0, -230.0);
    rt.frame(1.0 / 60.0);
    rt.settle_all();
}

/// Adds a note on the rows `from`..=`to` (both `ln-…` keys) with the given text.
fn add_note(rt: &mut Runtime<State>, from: &str, to: &str, text: &str) {
    tap(rt, from);
    if from != to {
        tap(rt, to);
    }
    tap(rt, "pill-note");
    scroll_page(rt);
    tap(rt, "composer-input");
    type_text(rt, text);
    tap(rt, "composer-add");
}

/// The Copy text that `buildFeedback` must produce for the open PR, from its own metadata.
fn expected_copy(rt: &Runtime<State>) -> String {
    let pr = rt.state.pr();
    let order = pr.file_order();
    feedback::build_feedback(&FeedbackInput {
        repo: &pr.repo,
        number: pr.number,
        title: &pr.title,
        head_sha: &pr.head_sha,
        head_ref: &pr.head_ref,
        base_ref: &pr.base_ref,
        file_order: &order,
        notes: &pr.notes,
    })
}

// The inbox, opening a PR, back, per-PR state, the empty inbox (spec/inbox.md).

#[test]
fn r2_inbox_starts_with_six_rows_in_order() {
    let mut rt = inbox();
    assert_eq!(rt.state.screen, Screen::Inbox);
    assert!(rt.find("inbox").is_some());
    let numbers: Vec<u32> = rt.state.pulls.iter().map(|p| p.number).collect();
    assert_eq!(numbers, [12, 7, 31, 108, 9, 54]);
    for n in [12, 7, 31, 108, 9] {
        assert!(rt.find(&format!("pr-row-{n}")).is_some(), "row {n} is drawn");
    }
    assert!(rt.find("inbox-empty").is_none());
    rt.wheel(195.0, 400.0, -400.0);
    rt.frame(1.0 / 60.0);
    rt.settle_all();
    assert!(rt.find("pr-row-54").is_some(), "the last row scrolls into view");
}

#[test]
fn r2_tap_pr_12_opens_its_diff() {
    let rt = runtime();
    assert_eq!(rt.state.screen, Screen::Diff);
    assert_eq!(rt.state.pr().number, 12);
    assert!(rt.find("ln-additions-6").is_some());
    assert!(rt.find("inbox").is_none());
}

#[test]
fn r2_back_returns_to_the_inbox() {
    let mut rt = runtime();
    tap(&mut rt, "back");
    assert_eq!(rt.state.screen, Screen::Inbox);
    assert!(rt.find("inbox").is_some());
    assert!(rt.find("ln-additions-6").is_none());
}

#[test]
fn r2_tap_pr_7_shows_its_own_title_files_and_diff() {
    let mut rt = inbox();
    tap(&mut rt, "pr-row-7");
    assert_eq!(rt.state.pr().title, "Bump the CLI parser to a new major version");
    assert_eq!(rt.state.pr().files.len(), 1);
    assert!(rt.find("file-0").is_some());
    assert!(rt.find("file-1").is_none(), "#7 has one file");
    assert!(rt.find("ln-deletions-5").is_some(), "#7's removed line is drawn");
    assert!(rt.find("ln-additions-7").is_none(), "#12's diff is not shown");
}

#[test]
fn r2_notes_and_viewed_on_12_survive_back_and_reopen() {
    let mut rt = runtime();
    add_note(&mut rt, "ln-additions-7", "ln-additions-8", "Second note on #12.");
    assert_eq!(rt.state.pr().notes.len(), 2);
    tap(&mut rt, "back");
    tap(&mut rt, "pr-row-12");
    assert_eq!(rt.state.pr().notes.len(), 2, "the note is still there");
    assert!(rt.find("note-1").is_some());

    tap(&mut rt, "file-0-viewed");
    tap(&mut rt, "back");
    tap(&mut rt, "pr-row-12");
    assert!(rt.state.pr().cards[0].viewed && rt.state.pr().cards[0].collapsed);
    assert!(rt.find("ln-additions-7").is_none(), "the viewed card is still collapsed");
}

#[test]
fn r2_notes_of_12_do_not_show_in_7() {
    let mut rt = runtime();
    add_note(&mut rt, "ln-additions-7", "ln-additions-8", "Only for #12.");
    tap(&mut rt, "back");
    tap(&mut rt, "pr-row-7");
    assert!(rt.state.pr().notes.is_empty());
    assert!(rt.find("note-1").is_none());
    assert!(rt.find("file-0-notes").is_none(), "no note badge on #7's file");
}

#[test]
fn r2_copy_in_7_uses_7s_metadata_and_only_its_notes() {
    let mut rt = inbox();
    tap(&mut rt, "pr-row-7");
    add_note(&mut rt, "ln-additions-5", "ln-additions-5", "Check the major bump.");
    tap(&mut rt, "pill-copy");
    let text = rt.state.copied_text.clone();
    assert!(text.starts_with(
        "Review of acme/tools#7: Bump the CLI parser to a new major version (head 9f8e7d6)"
    ));
    assert!(text.contains("Branch chore/parser-major → main."));
    assert!(text.contains("Check the major bump."));
    assert!(!text.contains("acme/widgets"));
    assert!(!text.contains("Cap the jitter"));
    assert_eq!(text, expected_copy(&rt));
    assert!(rt.take_copy_request().is_some());
}

#[test]
fn r2_empty_inbox_shows_the_empty_line() {
    let mut state = State::default();
    state.pulls.clear();
    let mut rt = Runtime::new(state, view, (390.0, 844.0), Env::new(false, 1.0));
    rt.frame(0.0);
    assert!(rt.find("inbox-empty").is_some());
    assert!(rt.find("pr-row-12").is_none());
}

// The seven diff-screen behaviours (SPEC §8), on PR #12.

#[test]
fn item1_tap_line_number_selects_it_and_shows_the_selected_pill() {
    let mut rt = runtime();
    assert!(
        rt.find("pill-clear").is_none(),
        "reading pill has no × before a tap"
    );
    tap(&mut rt, "ln-additions-7");
    assert_eq!(rt.state.selection_label().as_deref(), Some("7"));
    assert!(rt.find("pill-clear").is_some());
    assert!(rt.find("selection-label").is_some());
    assert!(rt.find("pill-kind-change").is_some() && rt.find("pill-kind-ask").is_some());
    assert!(rt.find("pill-note").is_some());
}

#[test]
fn item2_second_tap_extends_the_range_and_a_tap_inside_clears_it() {
    let mut rt = runtime();
    tap(&mut rt, "ln-additions-7");
    tap(&mut rt, "ln-additions-8");
    assert_eq!(rt.state.selection_label().as_deref(), Some("7–8"));
    tap(&mut rt, "ln-additions-7");
    assert!(
        rt.state.selection.is_none(),
        "a tap inside the selection clears it"
    );
    assert!(rt.find("pill-clear").is_none());
}

#[test]
fn item2_range_can_run_upwards_from_the_anchor() {
    let mut rt = runtime();
    tap(&mut rt, "ln-additions-8");
    tap(&mut rt, "ln-deletions-4");
    let (lo, hi) = rt.state.selection.unwrap().range();
    assert_eq!(
        (lo, hi),
        (4, 8),
        "anchor 8 to deletions 4 spans display rows 4..=8"
    );
}

#[test]
fn item3_plus_note_opens_the_composer_under_the_selection() {
    let mut rt = runtime();
    tap(&mut rt, "ln-additions-7");
    tap(&mut rt, "ln-additions-8");
    tap(&mut rt, "pill-note");
    assert!(rt.find("composer").is_some());
    assert!(rt.find("composer-input").is_some());
    assert!(rt.find("composer-kind-change").is_some() && rt.find("composer-kind-ask").is_some());
}

#[test]
fn item4_add_saves_a_note_and_the_pill_count_goes_up() {
    let mut rt = runtime();
    assert_eq!(rt.state.pr().notes.len(), 1);
    tap(&mut rt, "ln-additions-7");
    tap(&mut rt, "ln-additions-8");
    tap(&mut rt, "pill-note");
    scroll_page(&mut rt);
    tap(&mut rt, "composer-kind-ask");
    assert_eq!(rt.state.kind, NoteKind::Ask);
    tap(&mut rt, "composer-input");
    type_text(&mut rt, "Why not a constant?");
    tap(&mut rt, "composer-add");
    assert_eq!(rt.state.pr().notes.len(), 2);
    assert!(rt.state.selection.is_none(), "adding clears the selection");
    assert!(rt.find("note-1").is_some(), "the new note row is drawn");
    assert_eq!(rt.state.sorted_notes()[1].body, "Why not a constant?");
    assert_eq!(rt.state.sorted_notes()[1].kind, NoteKind::Ask);
}

#[test]
fn item5_copy_shows_copied_and_mirrors_the_feedback_text() {
    let mut rt = runtime();
    tap(&mut rt, "pill-copy");
    let expected = expected_copy(&rt);
    assert_eq!(rt.state.copied_text, expected);
    let request = rt
        .take_copy_request()
        .expect("Copy queues a clipboard write");
    assert_eq!(request.content().text(), expected);
    assert!(rt.accessibility_json().to_string().contains("Copied"));
    assert!(rt.find("copied-text").is_some());
    let deadline = rt.state.copied_until;
    assert!(
        !rt.state.expire_copied(deadline - 1.0),
        "still Copied 1 s after the tap"
    );
    assert!(
        rt.state.expire_copied(deadline),
        "back to Copy 2 s after the tap"
    );
}

#[test]
fn item6_viewed_collapses_the_first_card_and_tapping_again_expands_it() {
    let mut rt = runtime();
    assert!(rt.find("ln-additions-7").is_some());
    tap(&mut rt, "file-0-viewed");
    assert!(rt.state.pr().cards[0].viewed && rt.state.pr().cards[0].collapsed);
    assert!(
        rt.find("ln-additions-7").is_none(),
        "the card shows its header only"
    );
    tap(&mut rt, "file-0-viewed");
    assert!(!rt.state.pr().cards[0].collapsed);
    assert!(rt.find("ln-additions-7").is_some());
}

#[test]
fn item7_tapping_a_tab_changes_the_active_tab_and_changes_restores_the_page() {
    let mut rt = runtime();
    tap(&mut rt, "tab-overview");
    assert_eq!(rt.state.tab, Tab::Overview);
    assert!(rt.find("ln-additions-7").is_none());
    tap(&mut rt, "tab-changes");
    assert_eq!(rt.state.tab, Tab::Changes);
    assert!(rt.find("ln-additions-7").is_some());
}
