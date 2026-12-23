# Friction log, round two: Arm B (Exact / Contract), PR inbox

Each bullet: what I tried, what went wrong, time cost (minutes, rough), and whether I needed help.
No human help was needed.

## Reading and setup

- Read `spec/round2.md`, the fixtures, the three PNGs, my round-one FRICTION and DONE, then my
  source, in that order. About 6 minutes. The spec and the fixtures were enough to plan the
  data model (one `Pr` record per PR, with its files and diff rows).
- `exact feedback local` ran fine; it was already set up from round one.
- The offline docs for routes and components were enough. `routes` lines without a component
  compile (the list-detail pattern does this), and `searchParam(top(nav), "inbox")` reads the
  `/?inbox=empty` switch. That is the only way the root can read the URL in this app.

## Compiler errors (all fixed)

- `syntax-expected-expression` at a ternary that ends a line with `:`. Fix: wrap the whole ternary
  in `( … )`. The round-one note said `?` and `:` are not continuation lines; the parentheses fix it.
  About 2 minutes.
- `type-unknown-function` for `press=setViewed(k, !viewed)`. A prop typed `action(number, bool)`
  cannot be called with two arguments by the child, and the message says the name is not an
  action. Fix: a one-argument `toggleViewed(k)` action that flips the bit. About 4 minutes. The
  message is misleading: the name is an action prop, not an unknown function.
- Warnings kept, as in round one: `lower-termination-bound` (notes walk, capped with `slice`),
  `lower-row-lookup` (files look up prNotes and rows: fine for 3 files and at most 60 notes),
  `lower-text-px-width` (the hidden copy holder). Fixed: `lower-width-padding` (width 100% with
  padding on the PR row, fixed with `box-sizing="border-box"`) and `lower-count-plural`
  (`… 1 line` vs `… 6 lines`, now a `fn placeholderOf`).

## Tests

- The 10 hostless tests pass (5 round-one tests, now each opening PR #12 first, plus 5 new ones:
  inbox rows, open and back, #7 title/files/diff, notes survive back, copy on #7).
- The #7 copy test confirms the escaped quotes (`\"`) work in an expected string. Round one could
  not use quotes in test text; it was only a line-length problem, not a quoting one.
- Still missing: a hostless test for the empty state. The hostless test steps have no way to
  start at `/?inbox=empty` that I found in the grammar doc, so it lives in the Playwright spec only.

## Harness and environment

- `loop.sh start` ran in the foreground and did not return in one tool call: the dev server was
  started with `nohup … &` inside a subshell, and the shell tool waited on it. The tool moved the
  command to the background, so I waited for its completion notice instead of polling.
- Biggest time loss (about 35 minutes): inbox rows with `if` and `for` in a child component, and
  `if` next to `for`, rendered wrong on `/?inbox=empty`. The empty text got the list's test ID,
  rows appeared under the text, and `if` branches kept stale props after mount (the heading text
  was right, the branches were not). The DOM (checked with a small Playwright tree dump) showed
  it. Fix: put the inbox in `App`, and use `for` over a derived list (`emptyLines` or the list)
  with no `if` around it. No docs covered this, and the compile checks pass either way.
- A useful debug trick: `node` + the harness Playwright, with `executablePath` set to the
  `chromium_headless_shell` build in `~/.cache/ms-playwright`, dumps the DOM tree of a route.
  The harness `web-shot.mjs` shows the launch code.
- Warnings I added and kept: `lower-row-lookup` (files look up the notes and the rows).
  Fixed: `lower-width-padding` (box-sizing on the row), `lower-count-plural` (a `fn`).
- Time: about 2 hours wall clock, most of it the empty-state bug above.

## Summary

- Correction loops used: 3. Loop 1 was test, gate and frames (before fixes). Loop 2 was the
  `loop` run that stopped at the empty-state test. Loop 3 was the `loop` run that passed. The
  debug edits between loops 2 and 3 are part of loop 3's fix work.
- Tool or environment failures: the foreground `loop.sh start` (see above); `setViewed(k, bool)`
  (action with two arguments as a prop) rejected with a misleading message; the sibling `if`/`for`
  rendering bug (about 35 minutes); one background `start` + `gate` run that reported a refused
  connection at 07:47:22, not reproduced in the passing gate runs.
- Times I needed help: 0.
- Not done in three loops: inbox scroll to the bottom, inbox fonts, and a check at 360 px.
