# Results, round two: a PR inbox in front of the diff screen

Eval date: 2026-12-22. Worker: Claude Haiku 5.5 (`claude-agent/haiku`), one run per arm, one at a
time, one prompt each. Scorer: Claude Sonnet 5.6, who built none of it. The scorer reran every
arm's tests, ran `harness/score-round2.mjs`, mutated each arm and read the frames.

Task: `spec/round2.md`. Each worker added a PR inbox to its own round-one app, starting from tag
`round2-baseline` in a sparse worktree with only its own arm. Each arm's work is on branch
`r2/a-expo-rn`, `r2/b-exact` or `r2/c-rune`.

## Summary

**A (Expo) first, C (Rune) a close second, B (Exact) clearly third.** All three built the feature
and broke nothing from round one. A was fastest and cheapest and matched the inbox best. B has a
real bug: the sixth pull request is cut off and a user cannot scroll to it.

| | A: Expo RN | B: Exact | C: Rune |
| --- | --- | --- | --- |
| Checklist (0 to 8) | 8 | 8, but see #54 bug | 8 (after a scorer fix) |
| Round-one regressions (R1 to R7 pass) | 7 of 7 | 7 of 7 | 7 of 7 |
| Frames 01 to 06 vs own round one (SSIM) | 1.0 | 1.0 | 1.0 |
| Inbox visual (1 to 5) | **5** | **3** | **4.5** |
| Tests (0 to 4) | 4 | 3 | 4 |
| Tests rerun | 7 unit, 16 e2e, `tsc` pass | 10 hostless, 6 e2e pass | 20 pass |
| Wall time (min) | **5.1** | 14.1 | 7.1 |
| First gate pass (min) | **2.0** | 8.9 | 3.8 |
| Model requests | 31 | 64 | 35 |
| Input tokens (uncached) | 62 | 128 | 70 |
| Output tokens | 27,372 | 44,234 | 33,724 |
| Reasoning tokens | 22,801 | 52,759 | 31,983 |
| Cache read tokens | 3,140,376 | 9,173,618 | 4,332,214 |
| Cache write tokens | 103,756 | 166,222 | 135,270 |
| Peak prompt tokens | 138,511 | 200,977 | 170,025 |
| Tool calls (errors) | 49 (0) | 91 (2) | 69 (0) |
| User messages after the prompt | 0 | 0 | 0 |
| Source lines added / deleted | 512 / 221 | 275 / 111 | 554 / 130 |
| Test lines added / deleted | 179 / 0 | 82 / 1 | 151 / 17 |
| Notional cost (USD) | **0.25** | 0.71 | 0.40 |

## Speed

A wrote its first edit at 1.4 min, passed the gate at 2.0 and finished at 5.1. C passed the gate at
3.8 and finished at 7.1. B passed it at 8.9 and finished at 14.1; the last few minutes went on an
Exact rendering bug in the empty inbox.

Do not trust the times the workers wrote down. A said "about 35 minutes" (real: 5.1). B said "about
2 hours", with 35 minutes on one bug (real: 14.1 in total). C's round-two note also says 35.

## Tokens and cost

The totals equal the token columns on OpenCode's session rows, so the script adds them correctly.
Nothing looks wrong:

- Input of about 2 tokens per request is normal with prompt caching. Almost all of the prompt is
  counted as cache read or cache write.
- B's peak prompt of 201k tokens is possible: Haiku 5.5 has a 1M context window.
- OpenCode stored a cost of 0 for this provider. The cost here is notional, from the rates in
  `harness/metrics.py` (five times higher above 100k prompt tokens). It was not checked against an
  invoice.
- `shell_nonzero_exits` is 0 for all arms. Workers piped most commands, so it says nothing about
  failed builds or tests.
- B's two tool errors were edits that changed nothing.
- Source lines are not like for like: A copied the inbox data into `data.ts` by hand and C copied
  `inbox.json` (155 lines) into its app. B wrote the data inline in `app.contract`.

## What each arm struggled with

- **A:** nothing in the tools. It copied the fixture into TypeScript rather than test whether Metro
  can import it, chose where per-PR state lives, and fixed three wrong assertions of its own.
  `loop.sh loop` stops at the first failing step.
- **B:** `if` and `for` in a child component kept stale content after mount, with a passing compile
  check and no docs; it moved the inbox into `App`. Also a multi-line ternary parse error, a
  misleading message for a two-argument action prop, and a foreground `loop.sh start` that hung the
  tool. It ran out of correction loops with the scroll problem open.
- **C:** inbox row spacing had to be measured off the reference image; per-PR state meant moving
  constants into a record; two wrong assertions of its own.

## Issues found by the scorer

1. **B: #54 is unreachable.** The list box shrinks to the screen (685 px tall, 802 px of content)
   and clips the overflow, so the page itself cannot scroll. Only about 8 px of the sixth row
   shows. The checklist still passes because it reads text from the DOM, and a scripted tap can
   scroll a clipped box where a finger cannot. B's `DONE2.md` reports that the scroll frame is
   wrong, but not that a PR is lost. Read B's 8 of 8 with this in mind.
2. **B: Viewed ticks are not tested.** With back changed to drop Viewed ticks, all 16 B tests pass.
3. **B: `buildFeedback`'s no-notes case is still not checked**, as in round one. That is the
   missing test point.
4. **A:** Copy is hidden when a PR has no notes. This is the round-one behaviour, and the spec does
   not say either way.
5. **C:** `State::pr()` would panic if a diff were opened with no PRs. The app has no way to do
   that today (from C's own log; not tried).
6. None of the arms handles safe areas, and none ran on a phone.

## Visual

Inbox only; the diff screen is pixel-identical to each arm's round one, so those scores still hold
(A 3.5, B 2.8, C 4.0).

| Frame (SSIM) | A | B | C |
| --- | --- | --- | --- |
| inbox-populated | 0.79 | 0.70 | 0.77 |
| inbox-scrolled | 0.79 | 0.59 | 0.74 |
| inbox-empty | 0.99 | 0.97 | 0.99 |

- **A (5):** matches the reference; the low-looking SSIM is a one-pixel offset.
- **C (4.5):** same layout and row pitch; chips are a little smaller and text renders differently.
- **B (3):** fallback fonts, and the list is cut off with #54 missing.

## Tests and mutation

One mutation per arm: **back throws away that PR's notes and Viewed ticks** (checklist item 5).

| Arm | Result |
| --- | --- |
| A | 1 of 16 e2e tests fails (unit tests pass) |
| B | 1 of 10 hostless tests fails; dropping only Viewed ticks fails none |
| C | 1 of 20 tests fails, also when only Viewed ticks are dropped |

Round-one tests are all still there. The changes add "open #12 first". C also replaced a few
constants with the open PR's fields; no assertion was weakened that the scorer saw.

## Fairness and contamination

- **Isolation:** the scorer searched every tool call. No worker read another arm, the scorer,
  `RESULTS.md`, the main checkout or another worktree. B read its own saved shell output.
- **Other load:** not measured during the runs, so wall times are only roughly comparable. A ran
  with little else active. B and C ran while other OpenCode sessions were working on the same
  machine (an explainer experiment, a new project's builds, and during B a pipeline agent that
  also read the baseline B app from git, in its own directory). This could slow B and C. Scoring
  ran at a load of 0.6 to 1.4 on 28 cores.
- Workers ran as subagents from the workbench directory, so all three got the same global and
  workbench instructions.

## Scorer and script fixes

The scorer had only been run against a stub.

- `score-round2.mjs`, item 1: it wanted `Open pull requests` in that case. Rune's element tree
  holds the uppercase text that is on screen; the web arms keep the source case. The check now
  ignores case for that one string. C went from 7 to 8.
- `metrics.py`: `src/tests.rs` counted as source. It now counts as tests.
- Not changed: the scorer does not check that rows can be seen. Adding that after seeing the
  results would have changed the checklist, so the B bug is reported beside the score instead.

## Ranking

1. **A: Expo RN.** Best inbox, fastest, cheapest, no tool trouble.
2. **C: Rune.** Correct and well tested, still the best diff screen, a little slower and dearer.
3. **B: Exact.** A user-visible bug, a framework rendering fault to work around, twice the tokens.

## Compared with round one

| | Round one A / B / C | Round two A / B / C |
| --- | --- | --- |
| Wall time (min) | 8.3 / 8.1 / 13.3 | 5.1 / 14.1 / 7.1 |
| Tool calls | 48 / 58 / 108 | 49 / 91 / 69 |
| Cost (USD) | 0.36 / 0.64 / 1.53 | 0.25 / 0.71 / 0.40 |
| Tests (0 to 4) | 4 / 3 / 4 | 4 / 3 / 4 |

C improved the most: once the framework was learned, adding a screen cost about as much as in
Expo. That is what round two was meant to test. B did not improve.

Limits on this comparison: the tasks differ (a whole screen against one added page), round two had
a gate and a ready frame script, workers could read their own round-one notes, the visual scores
rate different screens, the two rounds' costs were computed differently, and the machine load was
not controlled.

**One run per arm.** Small differences (A against C especially) are inside the noise. A rerun could
change the times by more than the gap between them.
