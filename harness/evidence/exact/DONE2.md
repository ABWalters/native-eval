# DONE, round two: Arm B (Exact / Contract), PR inbox in front of the diff screen

## What works

- The app starts on the inbox (`/`): header `6 to read.`, six rows in `inbox.json` order, each
  with `repo · #n`, title, author chip and age chip. Test IDs `pr-row-<n>`.
- Tapping a row pushes the route `/pr/<n>` and opens that PR's Changes tab. `back` returns to the
  inbox.
- Each PR has its own title, branches, head SHA (first 7), files, Artifacts count, notes and
  Viewed ticks, from one `Pr` record in `app.contract` (`pulls()`).
- #12 is the round-one screen. #7 shows its one file `package.json` and its small diff (context 4,
  removed 5, added 5, context 6). The other four show one card per file with `… N lines`.
- Notes and Viewed ticks are kept per PR for the life of the app. #12 keeps its one note after
  back and reopen. #7 starts with none.
- Copy builds the feedback from the open PR's own metadata and only its notes.
- Empty switch: `/?inbox=empty` shows `0 to read.` and `No open pull requests.`
- The round-one diff screen is unchanged in the nine frames (SSIM 1.0 against round one).

## What does not work or is not done

- Inbox scrolled frame (`inbox-scrolled`, SSIM 0.59): the candidate does not scroll to the bottom
  like the reference. It still shows the header and cuts off #54. I did not fix this: the three
  correction loops were used up.
- Inbox populated frame (`inbox-populated`, SSIM 0.70): fonts. Inter and JetBrains Mono are not
  installed here, so text wraps differently. Layout, chips and dividers line up.
- The inbox markup is in `App` and not in a child component. A child component's `if` and `for`
  kept stale props after mount in this build (see FRICTION2). This is a workaround, not a clean
  split.
- The 360 px width was not checked. The chips and rows use `flex-wrap`, but nothing was measured.
- Round-one limits still apply: `buildFeedback` has no direct unit test, and the long copy-text
  line in `app.test.contract` is over 100 columns (one new line for #7 too).
- Warnings kept (as in round one): `lower-termination-bound`, `lower-row-lookup`,
  `lower-text-px-width`.

## Tests

Command (from the repo root, with the Exact binary on PATH):

    export PATH=$HOME/.cache/native-eval/exact-bin/bin:$PATH
    (cd arms/b-exact/app && exact check web app.contract && exact test)      # hostless, 10 tests
    arms/b-exact/loop.sh start
    arms/b-exact/loop.sh test                                                # check + hostless + Playwright (6)
    arms/b-exact/loop.sh gate                                                # inbox -> #12 -> back
    arms/b-exact/loop.sh frames                                              # nine captures and compare
    arms/b-exact/loop.sh stop

Results on the last run: `exact test` 10 of 10 pass. Playwright 6 of 6 pass. `gate: PASS`
(07:46:45). Frames: `inbox-empty` 0.97, `inbox-populated` 0.70, `inbox-scrolled` 0.59, and the six
diff frames at 1.0 against round one.

## Checklist (spec/round2.md §7), my own tick

1. App starts on the inbox with six correct rows: ticked (hostless and browser).
2. Tap #12, its diff opens: ticked (hostless and browser).
3. Back returns to the inbox: ticked (hostless and browser).
4. #7 shows its own title, files and diff: ticked (hostless and browser).
5. Notes and Viewed on #12 survive back and reopen: ticked (hostless: notes; the Viewed state is
   kept in `viewedIds`, not separately tested).
6. #12's notes do not appear in #7: ticked (hostless and browser).
7. Copy in #7 uses #7's metadata: ticked (hostless: exact text match).
8. The empty state shows: ticked (browser test at `/?inbox=empty`; not in the hostless tests).

## Logs and notes

- `FRICTION2.md` has the bullets and the summary.
- The background `start` + `gate` run I launched early reported a connection refusal at 07:47:22.
  That run was not the one that passed (see the gate PASS above, at 07:46:45). The server is
  stopped; `ss` shows nothing on 8766.
