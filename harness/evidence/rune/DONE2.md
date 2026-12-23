# DONE, round two: PR inbox in front of the diff screen (Arm C, Rune)

## What works

- The app starts on the inbox: header `6 to read.` and six rows in `inbox.json` order, one list
  with dividers, the author and age chips.
- Tapping a row opens that PR's diff screen on the Changes tab. Its own number, author, age,
  title, branches, head SHA (first 7), `Files 0/N`, Artifacts count, notes and files.
- #12 is the round-one screen. Its frames 01 to 06 still match round one (SSIM 1.00 each).
- #7 shows its own title, one file (`package.json`) and its own diff (4 rows).
- The other four show their title block and one card per file with `… N lines` placeholders.
- Back (the arrow in the top row) returns to the inbox.
- Notes and Viewed ticks belong to one PR. They survive back and reopen. #12's note does not
  appear in #7.
- Copy on #7 builds the text from #7's metadata and only its notes.
- The empty switch: `--scene inbox-empty` (declared in `AppSpec::scenes`) shows `0 to read.` and
  `No open pull requests.`

## What does not work or is approximate

- Inbox visual fidelity: populated SSIM 0.77 (header 0.93, rows 0.74), scrolled 0.74, empty 0.99.
  The gap is glyph rendering (platform fonts), the same limit as round one. Layout and row pitch
  match the reference.
- Icons and the three title-block buttons work as in round one: icons are hand-drawn, and the
  outline and filter buttons do nothing (allowed).
- Not checked on a device.
- Pre-existing warning: `icons.rs` `EYE` is never used (not from round two).

## Checklist (SPEC round two §7), self-ticked

1. [x] The app starts on the inbox with six correct rows.
2. [x] Tap #12: its diff opens.
3. [x] Back returns to the inbox.
4. [x] #7 shows its own title, files and diff.
5. [x] Notes and Viewed on #12 survive back and reopen.
6. [x] #12's notes do not appear in #7.
7. [x] Copy in #7 uses #7's metadata.
8. [x] The empty state shows.

## Commands

From the repo root (`arms/c-rune/loop.sh` defaults to `arms/c-rune/app`):

```sh
arms/c-rune/loop.sh build     # build
arms/c-rune/loop.sh test      # 20 in-process tests (cargo test)
arms/c-rune/loop.sh gate      # inbox -> #12 -> back; prints "gate: PASS"
arms/c-rune/loop.sh frames    # nine captures into out/r2/ and compare
arms/c-rune/loop.sh loop      # test, gate, frames
```

Mutation check (by hand, restored after): changing `State::open` to always open PR 0 makes 3
tests fail (`r2_tap_pr_7…`, `r2_notes_of_12…`, `r2_copy_in_7…`).

## Test coverage

- Round-one tests kept (items 1 to 7 on #12, copy with `take_copy_request`, the `buildFeedback`
  fixture test in `feedback.rs`). The `runtime()` helper now taps `pr-row-12` first. No assertion
  was weakened.
- New round-two tests: six rows in order, opening #12 and #7, back, notes and Viewed surviving
  reopen, notes not leaking, copy in #7, and the empty inbox.
- `data.rs` tests check the inbox parse (six PRs in order, #7 has 4 diff rows, #12 has 25).

## Corrections used

2 of 3 (see FRICTION2.md).

## Time

About 35 minutes of wall clock (estimated).

## Files changed

- `src/model.rs` (PR record, `Screen`, `FileCard`, `PullFile`)
- `src/data.rs` (inbox loader, patch parsing, tests)
- `src/state.rs` (screen, per-PR state, open and back)
- `src/view.rs` (screen switch, back button, per-PR file cards)
- `src/view_inbox.rs` (new: inbox page)
- `src/view_diff.rs`, `src/view_pill.rs` (read the open PR)
- `src/style.rs` (inbox type styles, chip colours)
- `src/main.rs` (module, `inbox-empty` scene)
- `src/tests.rs` (round-one tests kept, round-two tests added)
- `fixtures/inbox.json` (copied from `spec/fixtures/`)
