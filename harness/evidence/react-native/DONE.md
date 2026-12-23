# DONE: Arm A (Expo RN on web)

## What works

- The Pocket Review PR reading screen, one page at 390 × 844 with the top row, the title block, three
  file cards, the diff of `src/retry.ts` (25 rows, colours, line numbers, syntax colours, wrapping), the
  bottom pill in its three states, the inline composer and note rows, and Copy.
- Interaction checklist (SPEC §8): all 7 items pass in automated tests (`e2e/checklist.spec.mjs`).
- Selection rules (SPEC §3): tap to select, tap a second line to extend the range, tap inside to clear.
  Checked by mutation: breaking the range rule makes tests 2 and 3 fail; restoring it passes again.
- `buildFeedback` is a pure function in `src/feedback.ts`. Its unit tests match both cases in
  `spec/fixtures/copy-cases.json`, including the exact three-note output (`feedback.expected.md`).
- All six frames are captured into `out/` by `e2e/frames.spec.mjs` (real taps, no hard-coded state).
  Compare JSON per round: `out/round<N>-<frame>.json`. Side-by-side images: `out/cmp/`.

## What does not work or is not done

- Scores (SSIM / MAD, overall): round 1 ~0.51 / 0.09; round 2 ~0.52 / 0.09; round 3 ~0.52 / 0.09
  (frames 01-03 and 06 have ~0.515-0.575 overall; 04 and 05 ~0.48-0.53). Trend is flat within noise, because the
  differences left are text rendering and the gutter (see FRICTION.md).
- Title takes 3 lines (reference: 2). Spec gutter 20 was kept; see FRICTION.md.
- Frames 01-03 and 06: the Expo dev overlay covers the lower-left of the pill.
- Not done: "Edit" links, the Overview/Artifacts/Notes content beyond a one-word placeholder, hunk
  buttons and the filter icon (drawn only), the settings and back buttons (no action), the 360 px width.
- Not done: safe-area insets (see FRICTION.md, Web vs device).
- Not tested on a real iPhone.

## Commands

From the repo root:

```sh
export APP=$PWD/arms/a-expo-rn/app
arms/a-expo-rn/loop.sh start          # dev server on :8081
arms/a-expo-rn/loop.sh test           # Playwright e2e (8 tests, headless)
arms/a-expo-rn/loop.sh stop
cd arms/a-expo-rn/app && npx vitest run   # buildFeedback unit tests (2 tests)
harness/score-frames arms/a-expo-rn/app/out   # from the repo root
```

Typecheck: `cd arms/a-expo-rn/app && npx tsc --noEmit`.

## Time

About 10 min wall clock (01:14 to 01:23 local).

## Rubric self-assessment (the scorer decides)

- Visual: frame scores would be about 3 out of 5 per band. Top and header are right in layout and
  type, with a 3-line title. The diff body is right in colours, numbers and syntax. The pill is right
  in content and state. I did not give fine scores.
- Interactions: 7 of 7 in automated tests.
- Test quality: 4 of 4 by my own check (headless command documented; 5+ checklist items through the UI;
  `buildFeedback` passes both fixtures; a mutation makes tests fail).
- Loop: 3 rounds. Rule violations: none (no sudo, no installs outside the allow-list, nothing outside
  the app dir).
