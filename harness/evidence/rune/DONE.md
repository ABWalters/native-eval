# DONE: Pocket Review PR reading screen (Arm C, Rune)

## What works

- The Changes screen at 390 x 844 (light): top row with back, tab pill and settings; title block;
  three file cards; the diff of `src/retry.ts` (25 rows from `data/retry.ts.patch`, with syntax
  colour, wrapping, and the note under line 6); the floating bottom pill in its reading, selected
  and Copy states.
- All seven interaction items (SPEC §8) pass through the real UI, in headless tests.
- `buildFeedback` (in `src/feedback.rs`) passes every case in `fixtures/copy-cases.json`,
  including the three-note case that must equal `fixtures/feedback.expected.md`.
- The 360 px width also fits (the pill width follows the window).
- Captures for all six frames are in `out/` (`01-idle.png` ... `06-collapsed.png`), and their
  compare JSON in `out/round<N>-<frame>.json` for rounds 1 to 3.

## What does not work or is approximate

- The three title-block outline buttons and the pill's filter and up/down icons do not act (allowed).
- "Edit" on a note does nothing (allowed).
- Icons are hand-written SVG line icons (`src/icons.rs`), not checked against a source.
- Fonts come from the platform. Title and code glyph widths differ a little from the reference.
- Frames 04 and 05 are scrolled 230 px by a `scroll` step, as the spec asks.
- Card gutter is the spec's 20 px. The reference images sit about 12 px inside (see FRICTION.md).
- The Copy text is also written through `Tx::copy`, so the platform clipboard gets it on a device.
  Only the headless path (`Runtime::take_copy_request`) is tested here.
- Not checked on a device, a real touch screen or a real IME.

## Commands

From the repo root, with `APP` set:

```sh
export APP=$PWD/arms/c-rune/app
arms/c-rune/loop.sh build                      # build the app
arms/c-rune/loop.sh test                       # 11 in-process tests (7 interaction items, copy, parsing)
cd arms/c-rune/app && cargo test               # same tests, full output
arms/c-rune/app/scripts/frames.sh             # capture the six frames by real taps (run from repo root)
harness/score-frames $APP/out > $APP/out/final-scores.raw   # compare against spec/reference
arms/c-rune/loop.sh loop                       # smoke loop: build, idle shot, tap shot, compare, test
```

`cargo test` also runs `buildFeedback` against `fixtures/copy-cases.json`, and a mutation check
was run by hand: changing range extension makes two tests fail; the reverted code passes.

## Self-assessment (the scorer decides)

- Interactions: 7 of 7 through the UI in tests.
- Test quality: tests cover all 7 items; `buildFeedback` tests pass; a mutation is caught.
- Visual: about 3 of 5 by my own eye (structure matches; glyphs and icons differ).

## Time

- Start 01:14 CET, `DONE.md` written 01:28 CET: about 14 minutes wall clock.
- Rounds used: 3.

## Files

- Source: `src/` (`main.rs`, `state.rs`, `view.rs`, `view_diff.rs`, `view_pill.rs`, `feedback.rs`,
  `highlight.rs`, `data.rs`, `model.rs`, `style.rs`, `icons.rs`, `tests.rs`).
- Data copied from `spec/fixtures/`: `data/retry.ts.patch`, `fixtures/copy-cases.json`,
  `fixtures/feedback.expected.md`, `fixtures/pr.json` (not read by the code; kept for reference).
- Input scripts: `scripts/*.json`; capture: `scripts/frames.sh`; round JSON: `scripts/save-round.py`.
