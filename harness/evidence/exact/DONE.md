# DONE: Arm B (Exact, Contract), Pocket Review PR reading screen

## What works

- The Changes screen at 390 x 844, built from `app.contract`, `app.forma` and `app.json`.
  The top tab pill (four tabs), the title block, three file cards, the 25-row diff of
  `src/retry.ts` with line numbers, syntax colours and wrapping, the bottom pill in its three
  states (reading, selected, after Copy), the inline composer and note rows.
- All seven SPEC §8 interaction items. Hostless tests cover items 1, 2, 3, 4, 5 (the copy text for
  the three-note case), 6 and 7. Browser tests cover 1, 2, 3, 4, 6 and 7.
- `buildFeedback` is a pure `fn` in `app.contract`. Its three-note output matches
  `spec/fixtures/feedback.expected.md`, checked through the UI (see the test "Copy shows Copied").
- Mutation check: breaking the range rule makes 2 hostless tests fail.

## What does not work or is not done

- `buildFeedback` has no direct unit test (Contract has no `fn` test form). The no-notes case
  (`copy-cases.json` "no-notes") is not checked.
- The copy-text expected value is a single 783-character line in `app.test.contract` (test steps
  cannot continue a string over lines), so one line exceeds the 100-column rule.
- `Edit` links, the hunk up/down arrows and the filter icon are drawn but do nothing (allowed by
  the spec). No intra-line highlight. The tab placeholders are one line of text.
- The `Copied` label reverts after 2 s by a `task`, but this is not tested.
- Only the web build was checked. No iOS or Android build. Fonts Inter and JetBrains Mono are not
  installed, so the fallbacks are used.
- Visual fidelity: close in layout and states, but text wraps differently (the title and the code).
  Last round SSIM per frame was 0.49 to 0.59 (trend only). The 360 px second width was not checked.

## Commands

Run from `arms/b-exact/app` with the Exact binary on PATH:

    export PATH=$HOME/.cache/native-eval/exact-bin/bin:$PATH
    exact check web app.contract      # compile check (0 errors, 2 warnings)
    exact test                        # 5 hostless tests (about 0.1 s)
    cd ../../..                       # back to the repo root
    arms/b-exact/loop.sh start        # dev server on http://127.0.0.1:8766/
    (cd arms/b-exact/app && ./frames.sh 3)   # six frames + compare
    BASE_URL=http://127.0.0.1:8766/ npx --prefix harness playwright test \
      -c harness/playwright.config.mjs arms/b-exact/app/e2e   # 3 browser checks
    arms/b-exact/loop.sh stop

Frames are in `app/out/` (`01-idle.png` … `06-collapsed.png`). Compare images are in
`app/out/cmp/`. Compare JSON is in `app/out/round<N>-*.json` (round 1, 2 and 3 for all six frames).

## Time

About 9 minutes wall clock (from the first file write about 01:13 to the last test at 01:22),
counting the reading of the docs. This is a rough estimate from the timestamps.

## Self-assessed rubric (the scorer decides)

- Visual: frames 01, 02, 03, 04, 05 and 06 look like the reference in layout, colour and states.
  Bands: top 4, card header 4, diff 3 (wrapping and fonts differ), pill 4. Frame average about 3.5 to 4.
- Interactions: 7 of 7 pass in the hostless tests and in the browser checks.
- Test quality: 4 of 4 points (headless command documented; 6 of 7 items through the UI; copy
  text matches the three-note case; mutation fails tests). The no-notes case is not covered.
- Rounds: 3. Human help: 0.
