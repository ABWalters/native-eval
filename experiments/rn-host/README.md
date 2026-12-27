# A React Native desktop platform with a swappable drawing library

One C++ host runs React Native 0.89.1 (Hermes, Fabric, Yoga) and loads a drawing library through a
small C interface ([`host/backend.h`](host/backend.h)). Linux only.

| Part | What it does |
| --- | --- |
| `host/` | React Native, the event queue, the mounted view tree, scrolling, touch and text events, clipboard |
| `null/` | A drawing library that draws nothing, to test the host alone |
| `js/` | Bundling: React Native's **iOS** JavaScript, unchanged, with stand-ins for modules that need their own native code |
| `cmake/` | Builds React Native's C++ core and Hermes, from react-native-gtk |

```sh
experiments/rn-host/build.sh                # host and libraries
experiments/rn-host/bundle.sh list          # list, diff, busy or app
B=~/.cache/native-eval/rn-host
RNHOST_RELOADS=100 RNHOST_READY="#00050" $B/build/rnhost $B/build/librn_null.so $B/bundles/list.hbc
```

Needs Clang, CMake, Ninja, Node 22+, Rust, and `harness/setup-blood.sh` run with the same
`NATIVE_EVAL_CACHE`.

```sh
# A screenshot in a private headless sway, then the stress screens under harness/stress's input.
experiments/rn-host/shot.sh rune $B/bundles/list.hbc list.png
experiments/rn-host/bench/drive.py rn-rune rn-blood rune blood
# apps/react-native, unedited: open a PR, write a two-line note, copy, check the clipboard.
experiments/rn-host/bundle.sh app
experiments/rn-host/bench/app.py --shots $B/appshots
# Before timing: both libraries must put every box within 1 pt of the other.
experiments/rn-host/bench/boxes.py
# Timing: 10 alternating runs, then the tables. NATIVE_EVAL_GPUI is the built
# experiments/react-native-gpui directory of another checkout.
experiments/rn-host/bench/drive.py rn-rune rn-blood rune blood react-native gpui \
  --runs 10 --out $B/bench.json
experiments/rn-host/bench/summary.py $B/bench.json
```

Run the same `drive.py` command again to finish a run that was cut short. Runs wait while the load
average is over 4 (`--max-load`). To keep the apps off the desktop's buses, start it through
`harness/stress/isolate.py` once [PR #14](https://github.com/ABWalters/native-eval/pull/14) is in.

CPU time per changed frame is split into **apply** (the library taking a batch; for Blood, which
queues it, the time its loop then spends on it), **measure** (text layout, on the JavaScript thread),
**draw** (the rest of the drawing thread outside the host) and **host** (mounting and events, shared
code). Rune's apply only stores the batch: it builds its elements while drawing. GPU driver and
JavaScript threads are in the process total only.

Results: [RESULTS.md](RESULTS.md). What one colour change costs Blood: [REDRAW.md](REDRAW.md).

## The two drawing libraries

Both use the toolkit's public UI API, unmodified, and load the same Inter and JetBrains Mono files.

| | `rune/` | `blood/` |
| --- | --- | --- |
| Boxes | One absolutely placed element per view | Painted marks (`paint_rect`), layered between a group per clipping box and per field |
| Text | Rune wraps coloured spans | Painted one line and colour at a time (`paint_text`), so wrapping and spans are the library's own |
| Clicks | `on_press` on each pressable element | One `on_input` on the window and the library's own hit test |
| Wake from another thread | `Waker` | `post_event`, which is quicker than `sh.fd` ([REDRAW.md](REDRAW.md)) |
| Multi-line field | `text_input` with `return_inserts_newline` | Written here: typing, Enter and Backspace at the end of the text only |
| Not drawn | Span backgrounds | Span backgrounds, emoji, italic, underline, letter spacing, per-corner radii |

Things that cost time:

- **Rune:** `on_pressing_change` only watches, and without `on_press` taps did nothing. Building every
  mounted view halved the diff's frame rate, so both libraries skip what a scroll view does not show.
- **Blood:** no absolute positioning in the view tree; a shared library exports only `@export`
  functions, so a small forwarding library sits in front; every change redraws the whole window
  ([REDRAW.md](REDRAW.md)).
- **Blood:** `ui.app` routes no keys to its multi-line editor (the native `apps/blood` uses a
  single-line field for the note). Its painted text has no fallback font or letter spacing.

Icons are stand-in characters that Inter has.
