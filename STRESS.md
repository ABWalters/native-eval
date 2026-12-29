# Stress results

Three demanding screens in all seven stacks, on Linux. **All seven keep up with 30 row updates a
second and drop no input. They differ in long lists:** Rune, Blood, React Native GTK and both React
hosts scroll and jump smoothly, Tauri does with some late frames, and Exact cannot reliably jump to
the end.

The screens are defined in [spec/stress.md](spec/stress.md), which also says how each number is
taken and **what it does not mean**. In short: a headless compositor on one machine, medians of 5
runs, so compare stacks and do not read the values as what you would see on a display. To try one
yourself: `just stress rune list`.

## Main findings

- **Rune** is the quickest to show a long list (40 to 64 ms), with no gap over 25 ms.
- **Blood** jumps fastest (4 to 6 ms) and uses the least memory, plus about 200 MiB of GPU memory.
- **React Native GTK** works with the stock `FlatList`, with one gap over 25 ms in each scroll.
- **Exact** cannot reliably jump to the end of a virtualised list: it stops some rows short.
- **React+Blood and React+Rune** scroll without a late frame. A jump takes 35 to 53 ms, against 4
  to 28 ms in the pure hosts, because React has to send the rows. A tap takes 29 ms.
- **Tauri** works throughout, with the most memory of the stacks that virtualise.

### Huge list: 10,000 rows

| Stack | First rows ms | Frames/s | p95 frame ms | Gaps over 25 ms | Jump to end ms | Memory MiB (after start → after scroll) | GPU MiB |
|---|--:|--:|--:|--:|--:|--:|--:|
| React Native GTK | 339 | 62 | 16 | 1 | 46 | 164 → 200 | 12 |
| Exact | 208 | 62 | 16 | 3 | **fails** | 88 → 102 | 10 |
| Rune | 40 | 62 | 16 | 0 | 28 | 108 → 127 | 19 |
| Blood | 423 | 62 | 16 | 0 | 4 | 67 → 71 | 201 |
| React+Blood | 239 | 62 | 16 | 0 | 36 | 118 → 118 | 201 |
| React+Rune | 139 | 62 | 16 | 0 | 53 | 151 → 168 | 19 |
| Tauri | 446 | 59 | 32 | 17 | 50 | 312 → 583 | 50 |

### Huge diff: 20,000 lines

| Stack | First rows ms | Frames/s | p95 frame ms | Gaps over 25 ms | Jump to end ms | Memory MiB (after start → after scroll) | GPU MiB |
|---|--:|--:|--:|--:|--:|--:|--:|
| React Native GTK | 643 | 63 | 16 | 1 | 79 | 280 → 300 | 10 |
| Exact | 239 | 53 | 32 | 47 | **fails** | 108 → 125 | 10 |
| Rune | 64 | 62 | 16 | 0 | 11 | 132 → 137 | 19 |
| Blood | 442 | 62 | 16 | 0 | 6 | 76 → 80 | 201 |
| React+Blood | 269 | 63 | 16 | 0 | 35 | 156 → 142 | 201 |
| React+Rune | 189 | 62 | 16 | 0 | 37 | 181 → 171 | 19 |
| Tauri | 528 | 60 | 16 | 13 | 66 | 417 → 713 | 41 |

### Busy interaction: rows change 30 times a second

| Stack | Tap ms (median / p95) | Key ms (median / p95) | Row updates/s | Memory MiB | GPU MiB |
|---|--:|--:|--:|--:|--:|
| React Native GTK | 25 / 36 | 32 / 39 | 30 | 152 | 8 |
| Exact | 23 / 36 | 27 / 43 | 31 | 83 | 8 |
| Rune | 24 / 34 | 12 / 18 | 30 | 96 | 19 |
| Blood | 11 / 28 | 11 / 24 | 30 | 69 | 201 |
| React+Blood | 29 / 45 | 31 / 43 | 30 | 84 | 201 |
| React+Rune | 29 / 42 | 29 / 42 | 30 | 112 | 19 |
| Tauri | 21 / 38 | 20 / 38 | 30 | 299 | 33 |

In the busy screen Rune shows the first change after 24 ms but reaches the new button colour after
about 308 ms, because it fades colour changes by default.

## What each stack lacks

"Tried" cells come from running the app (`harness/stress/features.py`, and screenshots).

| Stack | Long lists | Screen reader (tried) | Drag to select text, by default (tried) | Emoji (tried) |
|---|---|---|---|---|
| React Native GTK | built in (`FlatList`) | yes | no | yes |
| Exact | built in, jump unreliable | yes | yes | yes |
| Rune | built in (`virtual_rows`) | yes | no | yes |
| Blood | building block (`VList`): the app tracks heights and feeds it the wheel | **no** | no | **boxes** |
| React+Blood | built in (`FlatList`, this repo's, on Blood's `VList`) | **no** | no | **boxes** |
| React+Rune | built in (`FlatList`, this repo's, on Rune's `virtual_rows`) | yes | no | yes |
| Tauri | built in (`FlatList` on the web) | yes | yes | yes |

"No" for selection means a drag did nothing in these apps, which use each stack's default text. It
does not mean the stack cannot make text selectable.

**Not tested:** typing with an input method (CJK composition), images, animation APIs, and how
well non-Latin scripts render. None of the three screens needs them.

## How much work each was

| Stack | Own code, lines | What got in the way |
|---|--:|---|
| React Native GTK | 194 | Little. |
| Exact | 128 | The Linux engine refuses some layouts that look valid, and a text field ignores its fill colour. Errors are clear. |
| Rune | 250 | Little. |
| Blood | 254 | The app handles scrolling itself. More code for the same screens. |
| React+Blood | 194 | No `setInterval`. `FlatList` and the host are this repo's code, not counted. |
| React+Rune | 194 | As React+Blood. |
| Tauri | 194 | Little. Leading spaces in code need `white-space: pre` on the web. |

The React stacks share their screens, so their line counts overlap. Line counts are a rough guide:
they leave out manifests and build scripts.

## Limits of this run

- Exact's rows above are from `a4f99825`. Run side by side with `4cf127c6` on 2026-12-29, both fail
  the jump, tie on the busy screen (tap 24 and 21 ms, key 28 and 27 ms) and scroll alike (10,000
  rows: 62 frames/s; diff: 55 and 57). Memory read about twice the table's on that day for both.
- Exact's jump is a failure of this app as written. The cause was not established: the app uses
  the documented `scrollIntoView(list, key)`.
- Scroll speed is calibrated to 6,000 px/s.
- Raw numbers: [harness/stress/results.json](harness/stress/results.json). Versions: those in the
  lockfiles and setup scripts; Tauri is the stable 2.13.1.

## Why the React hosts were slower, and what changed

The first run of these screens had React+Blood at 46 and 34 frames/s with a 89 ms tap, and
React+Rune at 1.8 to 3.2 s to first rows, 0.6 to 1 GiB, and no jump to end. Single traced runs
(`harness/stress/trace.py`) showed where the time went:

| Cost | Measured | Change |
|---|---|---|
| React+Blood read 4 KiB of the pipe per frame, so trees queued | 45 ms of an 85 ms tap | read all of it on each wake |
| React+Rune sent every row: 6 and 13.5 MiB trees | list: React 0.5 s, encoding 0.7 s, layout 0.7 s of 2.1 s | virtualised `FlatList` |
| React+Blood scrolled through React, a tree per step | scrolling lag 74 to 139 ms | the host scrolls; React is asked for rows |
| React+Rune's host was `rune-embed`, with no virtual list | jump to end failed | own host on `virtual_rows` |

Encoding and stringifying a screenful took 1 to 10 ms, so trees are still sent whole, without
incremental updates.
