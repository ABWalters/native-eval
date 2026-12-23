# Friction log (Arm C, Rune)

Minute counts are rough and overlap: the whole run took about 13 minutes by the clock
(01:14 to 01:27). "Outside help" means a person or another agent.
None was needed: every problem below was solved from the docs, the source, or my own tests.

## Problems

- **Build used the wrong app (about 4 min).** `loop.sh build` defaults to `APP=$ARM/smoke`. My
  first builds used the template, not `app/`, and reported `Finished` with no error. Fix: always
  set `APP` on the command line. Doc wish: the script should print which app it builds.
- **Capture helper hides failures (about 6 min).** `loop.sh shot` prints `saved <file>` even when
  the replayed script fails. The `grep -iE "error|panic"` filter drops the message. The first
  note frame failed this way: a tap on `composer-add` was "not shown" (outside the drawn window),
  and the PNG was never written. I found it only by running the binary directly. Doc wish: the
  helper should exit non-zero when the script or the snapshot fails, and print the script message.
- **`el()` is a row, not a column (about 10 min).** I put `.scroll(...)` on `el()` and the child
  laid out horizontally, so the page never scrolled (`scroll_y_max` was 0 in `--tree`). Switching to
  `col()` fixed it. Doc wish: say that `el()` is a row, and that a scroll viewport must be a column
  (the examples use `col()` but do not say why).
- **Absolute positions (about 5 min).** `El::absolute(left, top)` is relative to the parent's
  box, not the window. I first guessed the wrong frame and the pill was 52 px off. Doc wish: state
  the coordinate frame in the API index line.
- **Scroll sign and form (about 4 min).** Guessed the script form. `wheel` and `scroll` need
  `"x"`/`"y"` (or `"at"`) and a negative `dy` moves content up. The README shows `tap` and `type`
  but not `scroll`/`wheel`. Doc wish: a worked scroll example in "Headless input scripts".
- **Typed text was cut (about 3 min, my error).** The `type` step types one character every
  0.035 s by default. My `Add` tap came before the last characters, so the note was short. I added
  `"every": 0.01` and moved the tap later. Not an app bug.
- **Unkeyed sibling warning (about 2 min).** The debug build warned when a note or composer was
  inserted into a list of unkeyed line rows. Fixed by keying each row (`line-ln-...`).
- **No icon set (about 8 min).** `rune` has an `icon(...)` element and a `rune::Icon::svg`
  constructor, but no bundled icon set in the crate I depend on. I wrote 19 small line icons as SVG
  paths, from memory of the usual 24-pixel stroke style. They are close to the reference, but
  not checked against a source. Doc wish: say where the icon sets live and how to get one.
- **Fonts (not solved).** The mono and sans faces come from the platform (fontconfig here). The
  title wrap and code width differ slightly from the reference. I could not check the reference
  font. Doc wish: list the default families per platform, and how to bundle a font with
  `AppSpec::fonts`.
- **Headless clipboard.** Found `Runtime::take_copy_request()` by grepping `clipboard` in
  `docs/api-index.md`. It returns the queued write, so I did not need the `copied-text` fallback
  for the test. I still mirror the text into a `copied-text` element, as the spec asks.
- **Clicks need visible targets (about 3 min).** `Runtime::click` panics when the element is
  clipped. The composer controls are below the fold, so the tests scroll first with
  `Runtime::wheel`. Doc wish: an example of `wheel` plus `settle_all` in tests.
- **Harness dependencies.** `harness/score-frames` runs through `uv`, which installed `pillow`
  and `numpy` ("Installed 2 packages"). Those came from the harness owner's setup, not from my
  Cargo build. I did not add any dependency beyond `serde_json`, which is already in the lock.

## Guesses I made

- The `copied` label lasts 2 s on the runtime clock (`Tx::clock` plus a `poll` hook). The first
  version set a deadline from the wrong clock value, so the test now reads the deadline.
- "Note" in the reading pill is a grey, inactive button (`pill-note`). The spec does not name
  this case.
- The three title-block buttons do not act, as the spec allows.
- Card gutter: I kept the spec's 20 px. The reference frames sit about 12 px inside, so the cards
  look a little narrower than the reference. The spec text wins, as its §0 note says.

## Summary

- Rounds used: 3 (round 1 build and first captures; round 2 layout, scroll and test fixes; round 3
  mutation check, viewport-sized pill, formatting and line lengths). Round 3 changed no 390 px
  frame. Scores after round 2 and round 3 match.
- Tool or environment failures: 2 (the default `APP` in `loop.sh`, and `shot` reporting success on
  a failed script). Plus about 3 doc gaps (scroll form, `el()` is a row, absolute frame).
- Times human help was needed: 0.
- Easy: building with `el`/`col`/`row`, flexbox layout, `text(...).spans(...)` for syntax colour,
  `text_input` with `TextEdit`, the headless `Runtime` (taps, keys, wheel, tree, clipboard write),
  and the virtual clock. The whole screen compiled on the first try, and the in-process tests
  were quick to write.
- Hard: scroll containers (the `el`/`col` trap), absolute coordinates, script timing for typing,
  icons and fonts (not bundled), and finding the scroll sign and form without examples. The
  visual match is close in structure but not in glyph metrics.
