# Reference images

390×844 PNGs at 1× of Pocket Review's built web app (headless Chromium, DPR 1), rendered against
its made-up GitHub data (`PR_POCKET_FAKE_GITHUB`). The diff in `src/retry.ts` was lengthened to
25 rows and one file was removed (3 files), so the data matches `../fixtures/`. They are references
of **intent**, not pixel-exact targets for native text.

Frames 04 and 05 are scrolled about 230 px. Frame 05 follows 03/04 (a second note was added).
`../fixtures/feedback.expected.md` is the real app's Copy text for the three-note case.

How they were made: a throwaway copy of the app's server on a spare port with a scratch database,
Playwright taps on the real page (line number, `Note`, text, `Add`, `Viewed`), server stopped
afterwards.
