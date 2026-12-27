# What one colour change costs `rn-blood` (Blood 0.0.22, Linux)

**Released Blood cannot redraw only what changed.** Changing one item's colour redraws the whole
window, so the cost grows with the number of items on screen. `rn-blood` reshapes no text for such
a change, but everything from Blood's declaration to the GPU upload is done again.

## Numbers

A grid of small labelled boxes at 1600x1000, all of them on screen. One item's text colour changes
61 times, 10 times a second. Medians per change over 3 runs.

| Items on screen | 100 | 1,000 | 10,000 |
| --- | --: | --: | --: |
| Mutations from React | 2 | 2 | 2 |
| Nodes walked | 202 | 2,002 | 20,002 |
| Paint records declared | 202 | 2,002 | 20,002 |
| Paragraphs laid out / HarfBuzz shape calls | 0 / 0 | 0 / 0 | 0 / 0 |
| GPU upload | 17 KB | 173 KB | 1.7 MB |
| Declaring the views, ms | 0.07 | 0.52 | 1.7 |
| Library CPU, batch to present, ms | 1.0 | 2.3 | 4.6 |
| Process CPU, ms | 3.8 | 7.8 | 34 |
| Batch to present call, ms | 1.0 | 2.3 | 4.6 |

A background colour change gives the same picture.

- At 10,000 items the React Native host takes about 20 ms of CPU per change, most of the process
  total. That is outside the drawing library and was not investigated.
- The CPU clock moves between runs (`powersave` governor): single figures range by up to 2x.
  The counts and byte sizes are exact and do not move.
- The latency ends at the `wgpuSurfacePresent` call, not at the pixels on a display.

## What Blood's public API does not offer

Line numbers are in `pkg/ui` at `v0.0.22`.

| Missing | What happens instead |
| --- | --- |
| A damage rectangle or partial redraw | Every frame clears the whole target (`linux/wgpu_linux.c:1465`) |
| Retained GPU instances for an unchanged subtree | All instances are uploaded again each frame (`linux/wgpu_linux.c:652`, `:1451`) |
| Drawing a subtree to a texture and reusing it | `View.surface` is a slot for a native view (`view.blood:2853`) |

The reuse Blood does offer is `View.begin_memo` (`slab/memo.blood:734`). A hit copies the saved
declaration (`replay_memo`, `:633`) and can reuse its layout (`slab/memo_layout.blood`). The frame
still holds, encodes and uploads every mark.

`rn-blood` does not use it. React Native flattens layout-only views, so the grid is one node with
thousands of children. Memoizing runs of 64 siblings cuts the walk and the declared marks to 65 at
every size and draws the same pixels. Declaring then takes 0.65 ms instead of 1.3 to 1.7 ms at
10,000 items, but the library's CPU time does not measurably change.

## What `rn-blood` does

- A text change that only alters colours keeps the paragraph's line layout.
- The host wakes it with `post_event`. Blood 0.0.22 does implement `watch_fd` on Linux
  (`linux/shell_linux.c:940`), but waiting with `sh.fd` makes taps and keys on the busy screen
  slower: 41 and 40 ms against 25 and 28 ms (medians of 5 runs, no overlap between the two). The
  cause was not traced.

## The stress screens on 0.0.22

`rn-blood` behaves the same with 0.0.19 and 0.0.22. Medians of 5 runs each, alternating in one
session, list / diff / busy:

| | Blood 0.0.19 | Blood 0.0.22 |
| --- | --: | --: |
| First rows, ms | 409 / 459 / 424 | 430 / 452 / 422 |
| Scroll frames/s, list / diff | 62 / 62 | 62 / 62 |
| Jump to end, list / diff, ms | 54 / 69 | 53 / 69 |
| Tap / key, ms | 28 / 29 | 28 / 27 |
| Process CPU per frame, ms | 5.6 / 10 / 4.3 | 5.3 / 9.7 / 3.9 |
| Memory after the run, MiB | 166 / 210 / 147 | 166 / 211 / 147 |
| GPU memory, MiB | 201 | 201 |

First rows and memory differ from [RESULTS.md](RESULTS.md) with either version, so compare only
within one session.

## Run it

After `build.sh`:

```sh
experiments/rn-host/bench/redraw.py --shots ~/.cache/native-eval/redraw-shots
```

It runs each screen in a private headless `sway`. `bench/probe.c`, preloaded, counts GPU uploads,
shape calls and presents. `--lib` measures another build of `librn_blood.so`, to compare two
versions' numbers and screenshots.

## Not verified

- A real display or desktop session, HiDPI, another GPU or driver.
- Where Blood's time goes after the declaration: layout, encode and upload were not separated
  (no profiler on the machine).
- GPU time.
