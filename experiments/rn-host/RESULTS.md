# Benchmark: one React Native host, two drawing libraries

**All four gates pass.** Neither drawing library is better overall. React Native with Rune shows
long lists sooner and jumps to the end sooner. React Native with Blood uses less CPU and less
process memory, but about 200 MiB of GPU memory against 19 MiB. Scrolling, taps, keys and missed
input do not separate them.

The `rn-blood` and `blood` figures were measured with Blood 0.0.19. `harness/setup-blood.sh`
installs 0.0.22; [REDRAW.md](REDRAW.md) has its redraw cost per change.

## Gates

| Step | Gate | Result |
| --- | --- | --- |
| 1. Core and null library | 10,000-row list mounts; 100 reloads without a crash | pass |
| 2. Both libraries on the stress screens | List, diff, busy: scroll, jump, type; 30 reloads | pass |
| 3. The PR app, no screen edits | Open, two-line note, copy; clipboard checked | pass |
| 4. Benchmarks | Boxes within 1 pt; 10 alternating runs; no failed run (180 of 180) | pass |

## Summary (medians of 10 runs)

`rn-rune` and `rn-blood` are the new host. `rune` and `blood` are the native apps, `react-native`
is React Native GTK, and `gpui` is react-native-gpui.

| | rn-rune | rn-blood | rune | blood | react-native | gpui |
| --- | --: | --: | --: | --: | --: | --: |
| First rows, list / diff, ms | 93 / 84 | 273 / 281 | 67 / 68 | 443 / 445 | 346 / 649 | 314 / 311 |
| Scroll frames/s, list / diff | 62 / 62 | 62 / 63 | 62 / 62 | 62 / 62 | 62 / 63 | 57 / 32 |
| Jump to end, list / diff, ms | 38 / 54 | 55 / 69 | 30 / 21 | 4 / 5 | 41 / 58 | 42 / 69 |
| Tap / key, ms | 28 / 27 | 27 / 27 | 25 / 11 | 12 / 11 | 25 / 29 | 24 / 24 |
| CPU per frame, list / diff / busy, ms | 8.8 / 14 / 5.8 | 5.6 / 10 / 4.1 | 2.3 / 5.3 / 2.1 \* | 1.4 / 4.2 / 1.2 | 7.4 / 17 / 8.5 | 13 / 26 / 5.8 |
| Memory after scrolling, list / diff, MiB | 197 / 224 | 142 / 186 | 152 / 162 | 93 / 102 | 224 / 323 | 229 / 289 |
| GPU memory, MiB | 19 | 201 | 19 | 201 | 8–12 | 37 |

\* Native Rune fades colour changes, so it draws about 2,260 frames on the busy screen where the
others draw 1,400 to 1,700. Its CPU per frame there is not comparable; in total it used 4.8 s,
against 8.6 (rn-rune), 6.1 (rn-blood) and 1.6 (native Blood).

## How to read the numbers

- One machine (i7-14700, `powersave` governor), private headless `sway` at 60 Hz, private D-Bus
  session ([PR #14](https://github.com/ABWalters/native-eval/pull/14)'s wrapper). Load average 0.2
  to 4.1. The order of the stacks reverses on every other run.
- A winner needs a gap over 10% and over both interquartile ranges. "gaps over 25 ms: rn-rune" in
  the list table is 0 against 1 late frame: it passes the rule and means little.
- **Compare CPU time only within this run.** An earlier 2-run trial on a busier machine gave about
  half the list figure for rn-rune (3.9 against 8.8 ms). Clock scaling is a likely cause; not checked.
- gpui's list frame rate swings between 33 and 63 frames/s from run to run. Cause not checked.

## Why jump to end is slower than in the pipe version

The reported figures for the `apps/react-desktop` hosts
([PR #19](https://github.com/ABWalters/native-eval/pull/19), another session, 5 runs) are 36 / 35 ms
(React+Blood) and 53 / 37 ms (React+Rune) for list / diff. Ours are 38 / 54 (Rune) and 55 / 69
(Blood).

A trace of rn-rune on the diff shows the host scrolling within about 1 to 15 ms of the click. The
last rows do not exist yet: React Native's stock `FlatList` then renders them in JavaScript and
commits them (168 new views), typically 30 to 50 ms later, and once 280 ms later on a loaded
machine. The pipe version uses its own list on the toolkit's virtual list. Not traced: why rn-blood
is a further 15 to 17 ms behind rn-rune (about one 60 Hz frame).

## Missing features

| | rn-rune | rn-blood |
| --- | --- | --- |
| Multi-line field | Rune's own | Written here: type, Enter and Backspace at the end only |
| Emoji | yes | boxes, as in native Blood |
| Letter spacing, italic, underline | not checked | not drawn |
| Per-corner radii | not checked | not drawn |
| Span backgrounds | not drawn | not drawn |
| Text in a field | centred or wrapped by Rune | at the top, as in native Blood |
| Text weight | as the font | the same file looks lighter |

In both: one shadow layer only; icons are stand-in characters; no images, animation, accessibility,
IME, multiple windows, Expo modules or hot reload.

## Working with each library

Times are rough, from this session's notes.

| | Rune | Blood |
| --- | --- | --- |
| To passing stress screens | about 15 min | about 20 min, 13 of them on one stub |
| Code for the library | about 770 lines of Rust | about 1,100 lines of Blood and C |
| PR app | one line for multi-line input | a multi-line field, focus keys, spaces, border rings |
| Benchmark hooks | none | a C function, since batches are applied later |

**Rune pain:** `on_pressing_change` alone silently takes no taps; offscreen rows must be culled by
hand (the diff ran at 32 frames/s without it); one border colour per box; it calls `exit()` when the
compositor goes away, which crashed the host until it was handled.

**Blood pain:** no absolute positioning; no wrapping or coloured spans for painted text; the library
needs a second forwarding `.so` to export C names; `watch_fd` is a stub on Linux in 0.0.19, which
doubled input latency until found; no route from the keyboard to its multi-line editor; space arrives as a key and
not as text.

## Not verified

- A real display or desktop session, HiDPI, fractional scaling.
- The harness's size, idle CPU and PR-app startup figures (`harness/bench.py`) for the new host.
- Box positions on the PR app: the 1 pt check ran on the stress screens only.
- Text selection, IME, screen readers, `focus()` from JavaScript.
- GPU memory per frame or GPU time. Draw CPU leaves out driver threads.

## Full tables

Raw runs: [results/linux.json](results/linux.json).

### list

| Metric | rn-rune | rn-blood | rune | blood | react-native | gpui | rn-rune or rn-blood |
|---|--:|--:|--:|--:|--:|--:|---|
| first rows ms | 93.3 (71.3–116) | 273 (250–299) | 66.5 (59.3–83.5) | 443 (414–466) | 346 (332–378) | 314 (296–526) | rn-rune |
| frames/s | 61.9 (61.7–62.1) | 62.0 (61.7–62.3) | 62.1 (61.7–62.3) | 62.3 (61.9–62.5) | 61.9 (61.5–62.3) | 56.8 (32.9–62.5) | no winner |
| frame p95 ms | 16.4 (16.3–16.4) | 16.4 (16.3–16.4) | 16.3 (16.3–16.4) | 16.3 (16.3–16.4) | 16.3 (16.2–16.4) | 32.4 (16.1–32.8) | no winner |
| gaps over 25 ms | 0.00 (0.00–0.00) | 1.00 (1.00–1.00) | 0.00 (0.00–0.00) | 0.00 (0.00–0.00) | 1.00 (1.00–2.00) | 27.0 (0.00–146) | rn-rune |
| blank frames | 0.00 (0.00–0.00) | 0.00 (0.00–0.00) | 0.00 (0.00–0.00) | 0.00 (0.00–0.00) | 0.00 (0.00–0.00) | 0.00 (0.00–0.00) | no winner |
| jump to end ms | 38.0 (37.6–55.9) | 54.9 (53.4–69.9) | 29.8 (12.5–45.6) | 4.06 (3.72–4.67) | 41.3 (23.8–47.5) | 41.6 (20.2–70.5) | rn-rune |
| CPU ms/frame, process | 8.76 (8.24–9.78) | 5.61 (5.32–6.10) | 2.27 (1.86–3.00) | 1.38 (1.28–1.70) | 7.37 (4.90–7.85) | 13.4 (12.1–23.3) | rn-blood |
| CPU ms/frame, apply | 0.01 (0.01–0.02) | 0.05 (0.04–0.06) | - | - | - | - | rn-rune |
| CPU ms/frame, measure | 0.13 (0.12–0.17) | 0.04 (0.04–0.04) | - | - | - | - | rn-blood |
| CPU ms/frame, draw | 4.18 (3.72–4.82) | 1.59 (1.46–1.86) | - | - | - | - | rn-blood |
| CPU ms/frame, host | 0.79 (0.70–0.93) | 0.63 (0.58–0.74) | - | - | - | - | rn-blood |
| start memory, pss_mib | 148 (148–148) | 114 (113–114) | 133 (133–134) | 88.8 (88.7–88.9) | 188 (188–188) | 160 (159–160) | rn-blood |
| start memory, gpu_mib | 19.0 (19.0–19.0) | 201 (201–201) | 19.0 (19.0–19.0) | 201 (201–201) | 8.00 (8.00–8.00) | 37.0 (37.0–37.0) | rn-rune |
| end memory, pss_mib | 197 (196–199) | 142 (142–142) | 152 (147–152) | 92.5 (92.4–92.6) | 224 (224–226) | 229 (227–230) | rn-blood |
| end memory, gpu_mib | 19.0 (19.0–19.0) | 201 (201–201) | 19.0 (19.0–19.0) | 201 (201–201) | 12.0 (12.0–12.0) | 37.0 (37.0–37.0) | rn-rune |

Failed runs: rn-rune 0, rn-blood 0, rune 0, blood 0, react-native 0, gpui 0
Load average during the runs: 0.2 to 4.1

### diff

| Metric | rn-rune | rn-blood | rune | blood | react-native | gpui | rn-rune or rn-blood |
|---|--:|--:|--:|--:|--:|--:|---|
| first rows ms | 84.0 (72.5–97.3) | 281 (269–304) | 67.8 (51.4–97.6) | 445 (432–476) | 649 (638–673) | 311 (267–341) | rn-rune |
| frames/s | 62.2 (60.3–62.5) | 62.5 (62.1–62.5) | 61.9 (60.9–62.3) | 62.2 (61.9–62.3) | 62.5 (62.1–62.7) | 31.5 (31.3–32.5) | no winner |
| frame p95 ms | 16.3 (16.2–16.4) | 16.3 (16.2–16.4) | 16.4 (16.3–16.4) | 16.3 (16.3–16.4) | 16.3 (16.2–16.3) | 32.3 (32.2–32.5) | no winner |
| gaps over 25 ms | 0.50 (0.00–9.00) | 0.00 (0.00–0.00) | 0.00 (0.00–4.00) | 0.00 (0.00–0.00) | 0.00 (0.00–3.00) | 154 (149–155) | no winner |
| blank frames | 0.00 (0.00–0.00) | 0.00 (0.00–0.00) | 0.00 (0.00–0.00) | 0.00 (0.00–0.00) | 0.00 (0.00–0.00) | 0.00 (0.00–0.00) | no winner |
| jump to end ms | 53.9 (52.1–71.6) | 68.9 (64.7–93.0) | 20.7 (6.26–25.3) | 5.39 (3.53–6.72) | 58.0 (55.0–99.6) | 69.4 (51.0–80.4) | rn-rune |
| CPU ms/frame, process | 13.9 (8.15–15.4) | 10.0 (6.28–10.8) | 5.34 (4.58–6.32) | 4.19 (4.01–5.00) | 16.8 (16.4–17.7) | 26.0 (25.6–30.0) | rn-blood |
| CPU ms/frame, apply | 0.02 (0.02–0.03) | 0.13 (0.07–0.17) | - | - | - | - | rn-rune |
| CPU ms/frame, measure | 0.03 (0.03–0.03) | 0.01 (0.01–0.02) | - | - | - | - | rn-blood |
| CPU ms/frame, draw | 5.26 (2.76–6.34) | 1.96 (1.21–2.45) | - | - | - | - | rn-blood |
| CPU ms/frame, host | 1.10 (1.01–1.38) | 1.04 (0.84–1.27) | - | - | - | - | no winner |
| start memory, pss_mib | 172 (172–173) | 141 (141–141) | 157 (156–157) | 97.7 (97.6–97.8) | 304 (304–304) | 216 (213–218) | rn-blood |
| start memory, gpu_mib | 19.0 (19.0–19.0) | 201 (201–201) | 19.0 (19.0–19.0) | 201 (201–201) | 8.00 (8.00–8.00) | 37.0 (37.0–37.0) | rn-rune |
| end memory, pss_mib | 224 (222–225) | 186 (185–187) | 162 (162–162) | 102 (101–102) | 323 (323–323) | 289 (284–294) | rn-blood |
| end memory, gpu_mib | 19.0 (19.0–19.0) | 201 (201–201) | 19.0 (19.0–19.0) | 201 (201–201) | 10.0 (10.0–10.0) | 37.0 (37.0–37.0) | rn-rune |

Failed runs: rn-rune 0, rn-blood 0, rune 0, blood 0, react-native 0, gpui 0
Load average during the runs: 0.3 to 2.9

### busy

| Metric | rn-rune | rn-blood | rune | blood | react-native | gpui | rn-rune or rn-blood |
|---|--:|--:|--:|--:|--:|--:|---|
| first rows ms | 70.2 (55.4–91.2) | 248 (225–261) | 47.5 (42.9–63.3) | 261 (248–269) | 192 (171–209) | 292 (277–329) | rn-rune |
| tap ms | 28.3 (25.6–31.7) | 27.2 (24.6–32.4) | 24.8 (23.4–27.2) | 12.4 (9.88–14.3) | 24.8 (21.0–27.9) | 24.0 (22.8–25.0) | no winner |
| tap p95 ms | 38.4 (35.7–44.2) | 41.0 (37.6–47.7) | 34.7 (33.7–46.7) | 27.8 (17.5–34.7) | 35.9 (33.2–36.8) | 32.9 (31.5–33.6) | no winner |
| key ms | 27.0 (25.2–29.0) | 26.5 (24.5–28.2) | 10.8 (8.39–15.6) | 11.2 (9.39–17.9) | 29.4 (28.1–33.3) | 24.0 (22.5–25.4) | no winner |
| key p95 ms | 37.6 (34.8–39.8) | 39.1 (34.6–41.9) | 21.5 (17.8–27.1) | 23.5 (20.7–31.9) | 39.7 (37.0–43.8) | 33.2 (31.0–34.6) | no winner |
| taps missed | 0.00 (0.00–0.00) | 0.00 (0.00–0.00) | 0.00 (0.00–0.00) | 0.00 (0.00–0.00) | 0.00 (0.00–0.00) | 0.00 (0.00–0.00) | no winner |
| keys missed | 0.00 (0.00–0.00) | 0.00 (0.00–0.00) | 0.00 (0.00–0.00) | 0.00 (0.00–0.00) | 0.00 (0.00–0.00) | 0.00 (0.00–0.00) | no winner |
| row updates/s | 30.3 (30.0–30.3) | 30.3 (30.0–30.3) | 30.3 (30.3–30.3) | 30.7 (30.3–30.7) | 30.3 (30.0–30.3) | 30.3 (30.0–30.3) | no winner |
| CPU ms/frame, process | 5.84 (5.60–5.96) | 4.06 (3.62–4.11) | 2.10 (2.04–2.39) | 1.16 (1.04–1.42) | 8.47 (8.01–9.10) | 5.83 (5.43–6.18) | rn-blood |
| CPU ms/frame, apply | 0.01 (0.01–0.01) | 0.02 (0.02–0.02) | - | - | - | - | rn-rune |
| CPU ms/frame, measure | 0.08 (0.07–0.08) | 0.03 (0.03–0.03) | - | - | - | - | rn-blood |
| CPU ms/frame, draw | 3.00 (2.90–3.11) | 1.36 (1.22–1.41) | - | - | - | - | rn-blood |
| CPU ms/frame, host | 0.23 (0.22–0.24) | 0.21 (0.19–0.22) | - | - | - | - | no winner |
| start memory, pss_mib | 147 (147–148) | 114 (114–115) | 119 (119–120) | 90.1 (89.9–90.1) | 143 (143–143) | 144 (143–144) | rn-blood |
| start memory, gpu_mib | 19.0 (19.0–19.0) | 201 (201–201) | 19.0 (19.0–19.0) | 201 (201–201) | 8.00 (8.00–8.00) | 37.0 (37.0–37.0) | rn-rune |
| end memory, pss_mib | 156 (156–157) | 123 (123–124) | 120 (120–121) | 90.4 (90.2–90.5) | 176 (175–176) | 161 (160–161) | rn-blood |
| end memory, gpu_mib | 19.0 (19.0–19.0) | 201 (201–201) | 19.0 (19.0–19.0) | 201 (201–201) | 8.00 (8.00–8.00) | 37.0 (37.0–37.0) | rn-rune |

Failed runs: rn-rune 0, rn-blood 0, rune 0, blood 0, react-native 0, gpui 0
Load average during the runs: 0.2 to 1.7
