# Friction log, round two: Arm A (Expo RN on web), PR inbox

Each bullet: what I tried, what went wrong, minutes lost (rough), outside help (none).

## Build

- **Inbox data: I copied `inbox.json` into `src/data.ts` by hand.** Metro cannot be sure to import a
  file outside the app folder (`spec/fixtures`), so I did not try the import. I did not check this.
  Cost: 5 min. Doc note: say whether apps may import fixtures from outside their folder.
- **Where review state lives.** Viewed ticks and notes must survive back and reopen, but the diff
  screen unmounts on back. I moved Viewed, collapsed and notes into `review-state.ts` (pure
  functions) and keep them per PR in `App`. Selection, composer, tab and Copy text reset on each open,
  which the spec allows. Cost: 10 min to decide. Guess: collapse is kept per PR as well, so a card that
  was collapsed by Viewed stays collapsed on reopen.
- **Seeded note row.** The round-one note sat under display row 6. I now compute that row from the
  note's side and last line number instead of hard-coding it. Cost: 2 min.
- **Empty switch.** `/?inbox=empty` read with `window.location.search` and `URLSearchParams`, guarded
  by `Platform.OS === 'web'`. Native always shows the populated list. Logged, as TASK2 asks.
- **Eyebrow uppercase.** I used `textTransform: 'uppercase'` on `// Open pull requests`. The text in
  the DOM stays in its original case. Cost: 0.
- **Types only, no new packages.** I used plain `useState` and no router, as the brief allows.
  Cost: 0.

## Tests

- **First run: 3 of my own tests failed.** All three were my mistakes, not app bugs:
  1. `ln-additions-6` exists on #7 too. #7's `}` line is a context line on the additions side, so my
     "must not show" check was wrong. Fixed to check `ln-additions-7`. Cost: 3 min.
  2. The note text on #12 was hidden: `retry.ts` is collapsed by Viewed. The test now opens the card
     with the chevron (`file-0-collapse-toggle`), which does not change Viewed. Cost: 4 min.
  3. The Copy button only appears when a PR has at least one note (round-one rule). On #7 with no notes
     the pill shows a grey `Note` button, so `pill-copy` never appeared and the test waited 30 s.
     The test now adds one note on #7 first. The "No notes." copy text is tested in vitest instead.
     Cost: 8 min. Doc note: the spec does not say whether Copy must show when there are no notes.
- **`loop.sh loop` stops after a failing test.** It runs `set -e`, so a failed `test` step exits the
  script before `gate` and `frames` run. I ran `gate` and `frames` by hand. Cost: 2 min. This is a
  doc or script issue: `loop` should still run the other steps and report all failures.
- **Mutation check.** I made Viewed stop collapsing the card. The vitest unit test failed (1 of 7),
  and the script stopped before Playwright, so I did not see the e2e result for that mutation. I
  restored the file and checked it matched the backup. Cost: 3 min.
- **Playwright `page.getByText` and text nodes.** Text wrapped in several nodes can be hard to match
  with `getByText`. I used it only for full sentences in one node. Cost: 0.

## Visual

- **Inbox compare.** `inbox-populated` SSIM 0.79, `inbox-scrolled` 0.79, `inbox-empty` 0.99. The side-
  by-side shows the same header, list edges, row heights and title wrapping. What remains is text
  antialiasing and a few pixels of scroll offset (my wheel distance), not layout. I did not change
  the layout for these scores.
- **Round-one frames 01–06 vs my own round one:** SSIM 1, MAD 0 on all six. No regressions.

## Web vs device

- `position: absolute` and the hidden `copied-text` element: same as round one, not run on a device.
- The inbox uses no safe-area insets, as in round one. On a real iPhone the top of the inbox will sit
  under the status bar. Not fixed here.
- Font metrics and title wrapping will differ on iOS.

## Summary

- **Correction loops used:** 1 full `loop.sh loop` run (it found only my own test mistakes), then
  one extra `test`, `gate` and `frames` run after fixing those tests. No visual correction was needed
  after the first frame capture.
- **Tool or environment failures:** 0 crashes or hangs. One script issue (`loop` stops on the first
  failing step). No permission errors, no sudo, no installs.
- **Times I needed human help:** 0.
- **What was easy:** the inbox layout, reusing the round-one diff screen as it was, the per-PR state
  as pure functions, and the Playwright taps.
- **What was hard:** deciding where state lives so notes survive back, the Copy-only-with-notes rule
  (not in the spec), and matching the inbox text rendering to the reference.
