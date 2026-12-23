# The PR inbox, in front of the diff screen

The app starts on an **inbox page**. Tapping a pull request
opens the existing diff screen for that PR; **back** returns to the inbox. All data is made up and
lives in the app (no network): `fixtures/inbox.json`. Everything in `SPEC.md` still applies to the diff screen.

References (390 × 844, from Pocket Review's shipped list; images show intent, this text wins):
`reference/inbox/inbox-populated.png`, `inbox-scrolled.png`, `inbox-empty.png`.

## 1. Inbox layout

White page, one scroll, side padding 12, top padding 24, bottom padding 48, 20 px between header
and list. There is **no repository filter**, no top bar and no bottom pill.

- **Header** (12 px between the two lines):
  - eyebrow (mono 11 / 1.3, uppercase, letter spacing 0.08em, `muted`): `// Open pull requests`
  - heading (40 / 1.02, 700, −0.035em, `fg`): `6 to read.` (the number of PRs)
- **List**: one box with a 1 px `line` border, radius 8, `line2` dividers between rows.
- **Row** (the whole row is tappable; padding 16 horizontal and 12 vertical; 8 px between parts;
  at least 56 high):
  - `acme/widgets · #12` (mono 11, `muted`)
  - title (19 / 1.3, 600, −0.01em, `fg`), wraps
  - two chips, 6 px apart: **author** and **age** (mono 10.5, text `chip-fg`, background
    `chip-bg`, 1 px `chip-line` border, radius 4, padding about 2 × 6). The age is the fixed
    string from the data (for example `1d ago`); do not compute it from a clock.
- Six rows, in the order of `inbox.json` (newest first).
- **Empty**: the same header with `0 to read.`, and the line `No open pull requests.` (15, `muted`)
  instead of the list.

## 2. Opening a PR

- Tap a row: the diff screen of **that** PR, on the Changes tab, scrolled to the top.
- The diff screen shows that PR's own number, author, age, title, `head → base` branches, head SHA
  (first 7), file count (Changes tab, progress line, `Files 0/N`), Artifacts count, notes and files.
- **#12** is the screen of `SPEC.md`.
- **#7** has one file, `package.json`, with the small patch in `inbox.json` (a full diff with line
  numbers: context 4, removed 5, added 5, context 6).
- **The other four** show their own title block and one card per file, header plus the placeholder
  body `… N lines`. No diff, no notes.
- **Copy** builds the text from the open PR's metadata and **only that PR's notes**, in the
  `SPEC.md` §5 format.
- **back** (the arrow in the top row) returns to the inbox.

## 3. State

Notes and Viewed ticks belong to one PR. They are kept while the app runs: go back, open the same
PR again, and they are still there. They never show in another PR. #12 starts with its one note,
the others with none. What happens to selection, composer, tab and scroll position on back is free.

## 4. Empty state switch (test only)

No button or gesture in the UI. React Native and Exact on web start with an empty inbox at
`/?inbox=empty`; Rune has the headless scene `inbox-empty`.

## 5. Test IDs

New: `inbox` (the page), `pr-row-<n>` (**n is the PR number**: `pr-row-12`, `pr-row-7`, …),
`inbox-empty` (the `No open pull requests.` line). `back` already exists. All test IDs of `SPEC.md`
keep their meaning on the diff screen.

## 6. States to capture

`inbox-populated` (scroll top), `inbox-scrolled` (scrolled to the bottom), `inbox-empty`, and the
six diff-screen frames `01-idle` … `06-collapsed` of PR #12 (they must still look as before).
`harness/frames.mjs <stack>` captures and compares all nine.

## 7. Checklist (`harness/checklist.mjs`)

1. The app starts on the inbox with six correct rows.
2. Tap #12: its diff opens.
3. Back returns to the inbox.
4. #7 shows its own title, files and diff.
5. Notes and Viewed on #12 survive back and reopen.
6. #12's notes do not appear in #7.
7. Copy in #7 uses #7's metadata.
8. The empty state shows.
