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
experiments/rn-host/bundle.sh list          # list, diff, busy, app or input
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
# Blood's text fields: type, edit, select and focus them, check what React saw (wtype, wl-clipboard).
experiments/rn-host/bundle.sh input
experiments/rn-host/bench/input.py --shots $B/inputshots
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
| Text fields | `text_input`, with `return_inserts_newline` for multi-line | Blood's `field`; multi-line is written here ([Text input](#text-input-in-blood)) |
| Not drawn | Span backgrounds | Span backgrounds, emoji, italic, underline, letter spacing, per-corner radii |

Things that cost time:

- **Rune:** `on_pressing_change` only watches, and without `on_press` taps did nothing. Building every
  mounted view halved the diff's frame rate, so both libraries skip what a scroll view does not show.
- **Blood:** no absolute positioning in the view tree; a shared library exports only `@export`
  functions, so a small forwarding library sits in front; every change redraws the whole window
  ([REDRAW.md](REDRAW.md)).
- **Blood:** its painted text has no fallback font or letter spacing.

Icons are stand-in characters that Inter has.

## Text input in Blood

A plain single-line `TextInput` is Blood's own field. That field cannot wrap, mask or be read-only,
and Blood's multi-line editor (`View.editor` with `SharedDocument`) gets no keys under `ui.app`. So
[`blood/edit.blood`](blood/edit.blood) draws and edits multi-line, password (`secureTextEntry`) and
`editable={false}` fields using Blood's public parts: `ui.doc.Document` for the text and undo
history, `ui.edit_key`, `ui.edit_step` and `ui.edit_run` for the single-line field's shortcuts and
caret steps, and `View.on_input` for keys and the pointer.

Both fields keep React's `value` in control, send `onChangeText`, `onFocus` and `onBlur`, and obey
`ref.focus()`, `ref.blur()`, `autoFocus`, `maxLength`, `onSubmitEditing` and `submitBehavior`.
`maxLength` counts UTF-16 units and may split an emoji made of several code points. A password
cannot be copied or cut. A field that is not editable takes neither keys nor the pointer. The fields
this library draws also have a caret, selection by keys and mouse (double click: word, triple:
line), Up, Down, Home, End, word steps with Control, copy, cut, paste, undo and redo, break words
wider than the field, and scroll to keep the caret in view.

Missing, because released Blood (0.0.22, under `pkg/ui/`) does not offer it:

| Gap | What Blood would need |
| --- | --- |
| No input methods (CJK, on-screen keyboards) or preedit | The Wayland `text-input-v3` bindings, absent from `linux/third_party/`; without them `linux/ui_linux.h` leaves `UI_LINUX_HAS_TEXT_INPUT` unset and no `UI_CAP_IME` is reported |
| No dead keys or Compose | An xkb compose table in `linux/shell_linux.c` |
| No screen reader support | An AT-SPI adapter: `linux/shell_linux.c` builds with `UI_LINUX_A11Y_ENABLED 0` |
| A password or read-only field is this library's code | A masked and a read-only option on `View.field` |
| Multi-line editing is this library's code | Keyboard routing to `View.editor` under `ui.app`, with a painted caret and selection (`step.blood` and `view.blood` take single-line fields only) |

Missing in this host or library, which Blood does not prevent:

- The host passes no `selection`, `onSelectionChange`, `onKeyPress` or accessibility props.
- The Rune library ignores `secureTextEntry` (a password shows as typed), `editable`,
  `autoFocus` and `onSubmitEditing`.
- When `maxLength` cuts what was typed in the middle of Blood's single-line field, its caret moves
  to the end.
- The fields this library draws have no wheel scrolling, scroll bar, blinking caret or context menu,
  and its caret and selection assume left-to-right text.
- Undo history is lost when React sets a value other than the one typed.
