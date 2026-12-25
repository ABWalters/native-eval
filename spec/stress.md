# Stress scenarios

Three screens built in every stack, to see how each behaves under load and how much work it takes.
The data is made up and written by [`harness/stress/gen.py`](../harness/stress/gen.py), so every
stack draws the same rows. Window: 390x844, light, no animation of our own.

| Scenario | What is on screen | What is measured |
| --- | --- | --- |
| `list` | 10,000 rows of 40 to 94 px | time to first rows, scrolling, jump to end, memory |
| `diff` | 20,000 syntax-coloured lines of 19 px | the same |
| `busy` | 30 rows, 10 of which change 30 times a second, a text field and a button | delay from a key press or a tap to the screen |

Use the stack's own, idiomatic way to draw a long list. If it has none, write one and say so.
Results: [STRESS.md](../STRESS.md).

## Layout

A screen has a 56 px header and the content below it. Colours are exact and flat: the harness
finds things by them.

**List.** The header has an `End` button, 80x40, filled `#ff8800`, that jumps to the last row.
A row is `height` px tall. At `x` 8 to 32 it has a swatch 24 px wide and at least 24 px tall,
filled with the row's `colour`. From `x` 40: the `title` (14 px) and each `body` string on its
own 18 px line. Nothing wraps.

**Diff.** The same header. A line is 19 px tall. At `x` 0 to 6 a bar the full height of the line,
filled with its `colour`, then the line number and the spans in a monospace font at 12 px.
Span colours: `kw` `#7c3aed`, `str` `#4f6f58`, `num` `#737373`, `com` `#a3a3a3`, other
`#1a1a1a`. Added lines have the background `#e6f5e6`, removed lines `#fbe9e9`.

**Busy.** Top to bottom, each the full width:

1. A one-line text field, 56 px, filled `#ffee88`.
2. An echo bar, 40 px: it shows `len N` for the field's text and is filled `#884400` when N is
   even and `#004488` when N is odd.
3. A button, 56 px: it shows `taps N`, filled `#0088ff` when N is even and `#00aa44` when odd.
4. The 30 rows, 22 px each: the name and a value.

At tick `t` (30 per second) the rows `(t * 7 + k * 3) mod 30`, for `k` from 0 to 9, take the
value `t`.

## What the harness does

[`harness/stress/run.py`](../harness/stress/run.py) runs each build in a private headless `sway`
at 60 Hz, watches the compositor's frames and sends input through the Wayland virtual pointer and
keyboard protocols.

```sh
harness/stress/run.py                          # every stack and scenario, 5 runs each
harness/stress/run.py --scenario list rune     # one cell
harness/stress/features.py                     # screen reader and text selection, after a run
harness/stress/isolate.py COMMAND              # run any test this way
```

## Try it on a real display

Set up the stack once, as in [`LINUX.md`](../LINUX.md), then:

```sh
just stress rune list    # any stack; list, diff or busy
```

- **list, diff:** scroll fast with the wheel or touchpad, then press `End`. Look for stutter, blank
  areas and how long `End` takes.
- **busy:** type in the yellow field and click the button while the rows change. Look for letters
  or colours that lag behind.

Both scripts first start themselves again under [`isolate.py`](../harness/stress/isolate.py): a
D-Bus session bus on which nothing can be activated, and a runtime directory of their own, so that
no test reaches the desktop's buses or displays.

Scroll input is calibrated first: each toolkit scales it differently, so the harness measures how
far the content moves and then sends what gives 6,000 px/s.

| Number | Meaning |
| --- | --- |
| first rows | process launch to the first frame that shows row 0 (or the busy controls) |
| frames/s | frames whose content changed, during 5 s of continuous scroll input at 120 Hz. 60 is the most there can be |
| frame ms, gaps over 25 ms | the time between those frames. A gap over 25 ms means at least one missed frame |
| blank frames | frames during the scroll with no row in them |
| px/s | how fast the content really moved. 6,000 is the aim; read frames/s together with it |
| jump to end | releasing `End` to the first frame with the last row |
| tap, key ms | sending the input to the first frame where the button or echo bar changed colour; `settled` is the first frame with the new colour, later if the stack fades it |
| row updates/s | how often the 30 rows changed on screen. 30 is the aim |
| memory | PSS of the process tree and `nvidia-smi` GPU memory, before and after |

### What these numbers do not say

- A headless compositor has a timer, not a display. Frame timing shows whether an app produces
  frames in time on this machine. It does **not** show how smooth the app looks, tearing, or
  variable refresh behaviour.
- Delays leave out the keyboard or mouse, and the display. They include up to one frame (17 ms) of
  waiting for the compositor, and the capture itself. Compare stacks, not the absolute value.
- One machine, one window size, warm caches.
