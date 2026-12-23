# Friction log, round two (Arm C, Rune)

Minute counts are rough. "Outside help" means a person or another agent. None was used.

## Problems

- **Test assertion wrong (about 2 min, my error).** I wrote "PR #12's diff is not shown" as
  "`ln-additions-6` is absent on #7". But #7's closing context line is line 6, so that key exists
  on #7 too. The test failed once. Fix: use `ln-additions-7`, which only #12 has.
- **Tapping one line twice clears the selection (about 2 min, my error).** My test helper `add_note`
  tapped the same row twice for a one-line note. The second tap is "inside the selection" and
  clears it. Fix: tap the second row only when it differs from the first.
- **Guessed the inbox row spacing (about 6 min).** The tokens file lists chip colours and radii,
  but not the row padding or the title line height. I set the title to 19 / 1.3 (lh 24.7) and the
  row padding from the spec's ranges, then measured against the reference. My rows were 3 px
  shorter each. Fix: row padding top 13, bottom 14. The result is the reference's row pitch. The
  numbers came from the side-by-side image, not from a source.
- **Eyebrow and heading values (about 2 min, guess).** The spec gives mono 11 / 1.3 with 0.08em
  tracking, and 40 / 1.02 with −0.035em. I converted these to px (lh 14.3, tracking 0.88;
  lh 40.8, tracking −1.4). I did not check the px conversion against the spec's em base.
- **No place in the docs for per-item state (about 3 min, design).** The spec says notes and
  Viewed ticks belong to one PR. The round-one `State` had fixed fields and constants. I moved the
  per-PR data (files, rows, notes, cards) into a `Pull` record and added `State::pr()`. This
  touched most of the view and test code. Doc wish: a note on how to keep per-item state in a
  list-driven screen.
- **Round-one `FILES` constants gone (about 1 min).** Everything that read `FILES` or
  `data::NUMBER` now reads the open PR. I checked every call site with grep, so nothing was
  missed.
- **Fonts and icon glyphs (not solved, as in round one).** The inbox title and chip text look a
  little different from the reference. These are platform-font glyph differences, not layout.
- **Unused icon warning (not mine).** `icons.rs` has an unused `EYE` static. It was there before
  round two. I left it.
- **`pr()` panics on an empty inbox (design risk, not hit).** `State::pr()` indexes `pulls`. The
  inbox never calls it while empty, and the empty scene never opens a PR, so no test hits it.
  Log it for a later cleanup.

## Guesses I made

- Chip colours came from `spec/tokens.md` (`chip-bg`, `chip-line`, `chip-fg`). The chip radius
  is 4, as the tokens file says for meta chips.
- A `patch` value that is not `@@…` is treated as the bundled file name `retry.ts.patch`. The
  inbox fixture uses that name for #12 and an inline diff for #7.
- A PR with a diff shows its diff on the first file that has rows. The other files show
  placeholders.
- Test helpers: `runtime()` opens #12 first, so round-one tests still start on the diff screen.
  I did not change their assertions.

## Summary

- Correction loops used: 2 of 3. Loop 1 was `loop.sh loop` after the first build and gate (inbox
  populated 0.63). Loop 2 fixed the row padding (populated 0.77, scrolled 0.74). I stopped there:
  the rest is glyph rendering, the same font limit as round one.
- Tool or environment failures: none. `loop.sh build`, `test`, `gate` and `frames` all ran as
  documented. The wall time per full loop was about 37 to 39 s.
- Times I needed help: 0.
- What was easy: the round-one `Runtime` tests, the `pr-row-<n>` keys and the scene switch. Adding
  a scene (`inbox-empty`) took one line in `AppSpec::scenes`.
- What was hard: keeping notes and card state per PR without breaking round one. Most of the work
  was moving data from constants into a record and checking every reference.
