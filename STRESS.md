# Stress results

Three demanding screens in all seven stacks, on Linux. **All seven keep up with 30 row updates a
second and drop no input. They differ in long lists:** Rune, Blood and React Native GTK scroll and
jump smoothly, Tauri does with some late frames, and the other three have a real problem.

The screens are defined in [spec/stress.md](spec/stress.md), which also says how each number is
taken and **what it does not mean**. In short: a headless compositor on one machine, medians of 5
runs, so compare stacks and do not read the values as what you would see on a display. To try one
yourself: `just stress rune list`.

## Main findings

- **Rune** is the quickest to show a long list (40 to 64 ms), with no gap over 25 ms.
- **Blood** jumps fastest (4 to 6 ms) and uses the least memory, plus about 200 MiB of GPU memory.
- **React Native GTK** works with the stock `FlatList`, with one gap over 25 ms in each scroll.
- **Exact** cannot reliably jump to the end of a virtualised list: it stops some rows short.
- **React+Blood** manages 34 to 45 frames/s on the long screens, and its tap and key delay is about
  90 ms, against 11 to 33 ms elsewhere.
- **React+Rune** has no virtual list: all rows exist, so it needs 0.6 to 1 GiB, and jump to end
  does not work.
- **Tauri** works throughout, with the most memory of the stacks that virtualise.

### Huge list: 10,000 rows

| Stack | First rows ms | Frames/s | p95 frame ms | Gaps over 25 ms | Jump to end ms | Memory MiB (after start → after scroll) | GPU MiB |
|---|--:|--:|--:|--:|--:|--:|--:|
| React Native GTK | 339 | 62 | 16 | 1 | 46 | 164 → 200 | 12 |
| Exact | 208 | 62 | 16 | 3 | **fails** | 88 → 102 | 10 |
| Rune | 40 | 62 | 16 | 0 | 28 | 108 → 127 | 19 |
| Blood | 423 | 62 | 16 | 0 | 4 | 67 → 71 | 201 |
| React+Blood | 268 | 45 | 32 | 76 | 53 | 117 → 103 | 201 |
| React+Rune | 1,756 | 62 | 16 | 0 | **fails** | 623 → 688 | 17 |
| Tauri | 452 | 59 | 32 | 18 | 39 | 313 → 586 | 50 |

### Huge diff: 20,000 lines

| Stack | First rows ms | Frames/s | p95 frame ms | Gaps over 25 ms | Jump to end ms | Memory MiB (after start → after scroll) | GPU MiB |
|---|--:|--:|--:|--:|--:|--:|--:|
| React Native GTK | 643 | 63 | 16 | 1 | 79 | 280 → 300 | 10 |
| Exact | 239 | 53 | 32 | 47 | **fails** | 108 → 125 | 10 |
| Rune | 64 | 62 | 16 | 0 | 11 | 132 → 137 | 19 |
| Blood | 442 | 62 | 16 | 0 | 6 | 76 → 80 | 201 |
| React+Blood | 306 | 34 | 65 | 85 | 101 | 139 → 127 | 201 |
| React+Rune | 3,236 | 51 | 33 | 55 | **fails** | 963 → 1,077 | 17 |
| Tauri | 519 | 59 | 32 | 15 | 59 | 446 → 711 | 41 |

### Busy interaction: rows change 30 times a second

| Stack | Tap ms (median / p95) | Key ms (median / p95) | Row updates/s | Memory MiB | GPU MiB |
|---|--:|--:|--:|--:|--:|
| React Native GTK | 25 / 36 | 32 / 39 | 30 | 152 | 8 |
| Exact | 23 / 36 | 27 / 43 | 31 | 83 | 8 |
| Rune | 24 / 34 | 12 / 18 | 30 | 96 | 19 |
| Blood | 11 / 28 | 11 / 24 | 30 | 69 | 201 |
| React+Blood | 89 / 115 | 89 / 124 | 30 | 84 | 201 |
| React+Rune | 33 / 42 | 33 / 41 | 30 | 111 | 19 |
| Tauri | 21 / 38 | 19 / 38 | 30 | 307 | 33 |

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
| React+Blood | **hand-rolled**, and the host had to be patched to report the wheel | **no** | no | **boxes** |
| React+Rune | **none**, cannot be hand-rolled: no scroll events reach React | yes | no | yes |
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
| React+Blood | 242 | No `FlatList` or `setInterval`; the host had to be patched for the wheel. |
| React+Rune | 200 | No `FlatList` or `setInterval`; one colour per text, so syntax colouring is lost; the host refuses trees over 100,000 nodes. |
| Tauri | 194 | Little. Leading spaces in code need `white-space: pre` on the web. |

The React stacks share their screens, so their line counts overlap. Line counts are a rough guide:
they leave out manifests and build scripts.

## Limits of this run

- Exact's jump and React+Rune's jump are failures of these apps as written. The causes were not
  established: Exact's app uses the documented `scrollIntoView(list, key)`.
- Scroll speed is calibrated to 6,000 px/s. React+Blood needed a second correcting pass, and was
  measured again with it; the other stacks were within 10% and did not need it.
- Raw numbers: [harness/stress/results.json](harness/stress/results.json). Versions: those of the
  upgrade to the latest upstream releases.
