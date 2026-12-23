# DONE, round two: Arm A (Expo RN on web), PR inbox

## What works

- **Inbox** (`src/screens/InboxScreen.tsx`): header `// Open pull requests` and `6 to read.`, one
  bordered list of six rows in `inbox.json` order. Each row shows `repo · #n`, the title, and author
  and age chips. Rows are `pr-row-<n>`. Empty state: `0 to read.` and `No open pull requests.`
  (`inbox-empty`), reached with `/?inbox=empty`.
- **Opening a PR:** a tap on a row opens the diff screen of that PR, on the Changes tab, at the top.
  `back` returns to the inbox.
- **Per-PR content:** #12 is the round-one screen (its diff and its one seeded note). #7 has one
  file, `package.json`, with its own small diff. #31, #108, #9 and #54 show their title block, one card
  per file, and the `… N lines` placeholder. Artifacts counts come from the data.
- **State:** Viewed ticks, collapse and notes are kept per PR in `App` and survive back and reopen.
  Notes never show in another PR. Selection, composer and tab reset on each open.
- **Copy** builds the text from the open PR's metadata and its own notes only (`buildFeedback`).
- **Round-one behaviour:** unchanged. Frames 01–06 score SSIM 1, MAD 0 against round one.

## What does not work or is not done

- Inbox visual scores: `inbox-populated` SSIM 0.79, `inbox-scrolled` 0.79, `inbox-empty` 0.99. The
  remaining difference is text antialiasing and a few pixels of scroll offset.
- Copy appears only when a PR has at least one note (round-one rule). A PR with no notes shows the
  grey `Note` button, as before.
- Round-one items still not done: Edit links, the Overview, Artifacts and Notes content, the filter
  and hunk buttons (drawn only), the settings button, and the 360 px width.
- Safe-area insets are not used; the inbox and the diff screen would sit under the iPhone status bar.
- Not tested on a real iPhone.
- Mutation check: one behaviour broken (Viewed no longer collapses the card) makes a vitest test fail.
  The e2e result for that mutation was not seen, since the script stopped at vitest. The file was
  restored.

## Checklist (spec/round2.md §7)

- [x] 1. The app starts on the inbox with six correct rows (`e2e/inbox.spec.mjs` test 1)
- [x] 2. Tap #12: its diff opens (test 2)
- [x] 3. Back returns to the inbox (test 3)
- [x] 4. #7 shows its own title, files and diff (test 4)
- [x] 5. Notes and Viewed on #12 survive back and reopen (test 5)
- [x] 6. #12's notes do not appear in #7 (test 6)
- [x] 7. Copy in #7 uses #7's metadata (test 7)
- [x] 8. The empty state shows (test 8)

All eight are driven through the UI. The round-one checklist (`e2e/checklist.spec.mjs`) still passes
with a first step that opens #12.

## Commands

From the repo root:

```sh
arms/a-expo-rn/loop.sh start       # dev server on :8081
arms/a-expo-rn/loop.sh test        # vitest unit tests, then Playwright e2e (headless)
arms/a-expo-rn/loop.sh gate        # inbox -> #12 -> back: prints "gate: ... PASS"
arms/a-expo-rn/loop.sh frames      # nine frames into app/out/r2/ and compare
arms/a-expo-rn/loop.sh stop
```

Typecheck: `cd arms/a-expo-rn/app && npx tsc --noEmit` (passes).

Last results: `loop.sh test` 7 unit tests and 16 e2e tests pass; `gate: PASS`; `frames` ran with
the scores above.

## Corrections

Loops used: 2 of 3. The first `loop.sh loop` found three failing tests, all in my own test code;
fixed. The second run of tests, gate and frames passed. I did not make visual changes after the
first capture, because the remaining inbox difference is text antialiasing.

## Time

About 35 minutes of wall-clock time.
