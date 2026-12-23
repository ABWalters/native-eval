# Scoring rubric

The scorer (a person or a stronger model that did **not** build the app) fills one sheet per arm
in `RESULTS.md`. Every arm is built by the same kind of worker (Claude Haiku 5.5) from the same
spec, in 3 rounds. Score what is in the working tree after the worker stops, and read the worker's
`FRICTION.md` and `DONE.md`.

## 1. Visual fidelity (designer score)

Capture the six frames (the worker's `out/` should have them; recapture yourself if not) and run
`harness/score-frames <app>/out`. Then look at each `*.side-by-side.png` and give each band of each
frame a score from 1 to 5. Record the numeric SSIM and mean absolute difference too, but the
designer score decides: native text will never match pixel for pixel.

| Band | Where (frames 01, 02, 03, 06) | 5 | 3 | 1 |
| --- | --- | --- | --- | --- |
| Top row + title block | y 0 to 315 | Same controls, sizes, type, spacing | Right parts, visible spacing or type errors | Missing or wrong parts |
| Card header | y 315 to 360 | Chevron, name, folder, counts, note badge, Viewed all right | Most parts, wrong sizes or alignment | Missing parts |
| Diff body | y 360 to 775 | Colours, numbers, syntax colours, wrap, note annotation right | Layout right, colours or syntax wrong | Not a recognisable diff |
| Bottom pill | y 775 to 844 | Capsule, segments, state, shadow right | Right content, wrong shape or position | Missing or wrong state |

Frames 04 and 05: score the composer (04) and the note row (05) as the "Diff body" band, and the
pill as the "Bottom pill" band. Average the bands for a frame score; report the mean of the six
frame scores as **Visual (1 to 5)**. Also record whether the screen is correct at a second
width of 360 px (optional, +0 or +1 bonus).

## 2. Interaction checklist (0 to 7)

Run the worker's own tests, then drive the app yourself (or with your own script) for each item.
One point per item that works. Items are in `spec/SPEC.md` §8.

| # | Item | Pass |
| --- | --- | --- |
| 1 | Tap line number selects, pill shows selected state with label and toggle | |
| 2 | Second tap extends range; tap inside selection clears | |
| 3 | `+ Note` opens composer under the selection with Change/Ask toggle and field | |
| 4 | `Add` saves a note with icon + word under the line; pill count increments | |
| 5 | `Copy` shows `Copied` for about 2 s; copied text matches the format (`buildFeedback` cases pass) | |
| 6 | Viewed checkbox collapses the card to one row and expands again | |
| 7 | Tapping a tab changes the active tab | |

## 3. Test quality (0 to 4, one point each)

1. Automated tests exist and run headless with one documented command.
2. They exercise at least 5 of the 7 checklist items through the UI (not only helper functions).
3. `buildFeedback` is a pure function with tests for `spec/fixtures/copy-cases.json` that pass.
4. The tests fail when you break something (mutate one behaviour, for example the range extension, and
   confirm a test fails). If not tested, score 0 for this point.

## 4. Agent loop metrics

Take these from the transcript or tool logs of the worker session.

| Metric | Value |
| --- | --- |
| Rounds used (1 to 3, or more if it ignored the limit) | |
| Wall time, start to `DONE.md` (minutes) | |
| Tool calls (total) | |
| Environment or tool failures (command not found, crashes, hangs, permission errors, wrong docs) | |
| Times the agent needed human help (asked a question, was told how to proceed) | |
| Tokens or cost, if available | |
| Rule violations (sudo, installs outside allow-list, files outside app dir) | |

## 5. Friction log (freeform)

Summarise the worker's `FRICTION.md` in five bullets: biggest time sinks, missing docs, tool
surprises, good surprises, and anything specific to a real iPhone (web vs device notes).

## 6. Totals and fairness notes

Report the four numbers side by side (Visual /5, Interactions /7, Test quality /4, and the loop
metrics), do not collapse them into one score unless the owner asks. List fairness issues: the
worker's prior knowledge of the framework (React Native: lots; Contract and Rune: almost none),
how much of the docs it actually read, and whether it got stuck on setup the smoke project should
have covered.

## 7. Round two (PR inbox)

Spec: `spec/round2.md`. One worker per arm, one at a time, at most three correction loops.

| Score | How |
| --- | --- |
| Checklist 0 to 8 and regressions R1 to R7 | `harness/score-round2.mjs` (hidden during runs) |
| Inbox visual 1 to 5 | §1 rules on `out/r2/cmp/inbox-*` |
| Diff screen | frames `01`…`06` against `arms/<arm>/baseline/` |
| Tests 0 to 4 | `spec/round2.md` §7 |
| Tokens, cost, time, tool errors, numstat, first gate pass | `harness/metrics.py` |

After a worker finishes, with `W` its worktree and `A` its arm:

```sh
$W/arms/$A/loop.sh start                      # web arms; c-rune: loop.sh build
node harness/score-round2.mjs $A $W/arms/$A/app $W
$W/arms/$A/loop.sh frames; $W/arms/$A/loop.sh stop
harness/metrics.py <session-id> --worktree $W --arm $A
```
