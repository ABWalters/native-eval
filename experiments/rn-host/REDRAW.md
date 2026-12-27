# What one colour change costs `rn-blood` (Blood 0.0.22, Linux)

**Released Blood cannot redraw only what changed.** Changing one item's colour redraws the whole
window, so the cost grows with the number of items on screen. A text colour change lays one
paragraph out again, with no HarfBuzz shape call, and everything from Blood's declaration to the
GPU upload is done again.

## Numbers

A grid of small labelled boxes at 1600x1000, all of them on screen. One item's text colour changes
61 times, 10 times a second. Medians per change over 3 runs.

| Items on screen | 100 | 1,000 | 10,000 |
| --- | --: | --: | --: |
| Mutations from React | 2 | 2 | 2 |
| Nodes walked | 202 | 2,002 | 20,002 |
| Paint records declared | 202 | 2,002 | 20,002 |
| Paragraphs laid out / HarfBuzz shape calls | 1 / 0 | 1 / 0 | 1 / 0 |
| GPU upload | 17 KB | 173 KB | 1.7 MB |
| Declaring the views, ms | 0.07 | 0.51 | 1.3 |
| React Native host CPU (`host_ms`), ms | 0.33 | 2.7 | 22.5 |
| Library CPU, batch to present, ms | 1.0 | 2.3 | 4.3 |
| Process CPU, ms | 3.8 | 7.8 | 33 |
| Batch to present call, ms | 1.0 | 2.3 | 4.3 |

A background colour change lays out no paragraph and otherwise gives the same picture.

- The host's CPU is spent before the drawing library gets the batch. At 10,000 items, timers around
  its steps in `host/runtime.cpp` put 21.7 ms in `pullTransaction`, 0.4 ms in applying the mutations
  and under 0.01 ms in reporting the mount. `pullTransaction` runs React Native's differ on the
  drawing thread. A likely reason for its size, not profiled: view flattening makes some 20,000
  views siblings.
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

`rn-blood` does not use it. A trial that memoized runs of siblings did not measurably change the
library's CPU time; its code is not in this repo, so no figures are given.

## What `rn-blood` does

- A change to a text's runs, colour included, lays that paragraph out again.
- The host wakes it with `post_event`. Blood 0.0.22 does implement `watch_fd` on Linux
  (`linux/shell_linux.c:940`), but a trial that waited with `sh.fd` had slower taps and keys on the
  busy screen. That code is not in this repo, and the cause was not traced.

## The stress screens on 0.0.22

`rn-blood` behaves the same with 0.0.19 and 0.0.22. Medians of 5 runs each, alternating in one
session, list / diff / busy:

| | Blood 0.0.19 | Blood 0.0.22 |
| --- | --: | --: |
| First rows, ms | 414 / 425 / 404 | 412 / 420 / 406 |
| Scroll frames/s, list / diff | 62 / 62 | 62 / 62 |
| Jump to end, list / diff, ms | 54 / 72 | 53 / 69 |
| Tap / key, ms | 28 / 29 | 28 / 27 |
| Process CPU per frame, ms | 5.6 / 10 / 4.3 | 5.2 / 9.7 / 3.9 |
| Memory after the run, MiB | 172 / 217 / 153 | 172 / 217 / 153 |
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
  (no `perf` on the machine).
- What inside `pullTransaction` takes the time.
- GPU time.
