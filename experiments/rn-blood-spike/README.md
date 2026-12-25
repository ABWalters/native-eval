# Spike: Blood `ui` under a JavaScript-thread host

React Native measures text on its JavaScript thread while another thread draws. This spike checks
that a Blood `ui` window allows that, on Linux, with Blood 0.0.22.

`bridge/` is a Blood package that exports six C functions. `spike.cpp` loads it as a shared library
and checks, in a private headless sway:

1. 10,000 strings measured on a second thread while the first one draws them.
2. The measured width of each string against the width read back from a screenshot.
3. 1,000 cross-thread wake-ups on an idle window, and 1,000 while drawing and measuring.

## Result

**Passes**, with two limits that a host has to handle (below).

- Widths: all 10,000 within 1 point of the drawn width at output scales 1, 1.25, 1.5 and 2. The
  largest difference was 0.95 point at scale 1, where one screen pixel is a whole point, and 0.48
  point at scale 2. Each string ends in `" |"`, and the bar's position on screen gives the
  width. The font kerns a letter against the following space, so the space has to be part of the
  measured string.
- Wake-ups: none lost. Idle latency stayed under 2 ms. While drawing, delivery waits for the frame
  (about 15 ms at 60 Hz).
- No crashes, and repeat measurements were identical at a fixed scale.

Blood 0.0.22 measures with its own FreeType and HarfBuzz objects behind a mutex, so no separate
measuring context was needed. In 0.0.19, which `apps/blood` notes still mention, measuring used the
drawing objects (read from the source, not run).

### Limits

- **Data race on a scale change.** When the compositor changes the window scale, the drawing thread
  writes `LinuxShell.scale` while `blood_ui_measure_text` reads it without a lock. ThreadSanitizer
  reports it when the output scale is changed during the measure phase; nothing crashed, and no
  wake-up was lost. A host must measure again after a scale change anyway.
- **No CJK in the default faces.** Blood has one fixed fallback font (DejaVu Sans or Noto Sans) and
  does not ask the system for others, so CJK draws as empty boxes. The test registers Noto Sans CJK
  as an app face. Text that mixes scripts has to use that face for the whole run.
- The event queue holds 255 events. In a burst of 1,000 posts with nobody polling, 745 were refused.
  `post_event` returns 0 for those, so the host can tell. Coalesce wake-ups on the host side.

## The C interface

`bridge_open`, `bridge_close`, `bridge_font`, `bridge_measure`, `bridge_post`, `bridge_poll` and
`bridge_present`. `blood build --emit cdylib --emit-header` writes the header, including the layouts
of `TextRun` and `HostEvent`. Each export is a few lines that provide `ui.WindowHost`. Threads that
Blood did not start call `blood_thread_enter` and `blood_thread_leave`.

This drives the low-level host with flat text runs. It does not use Blood's layout or widgets, so a
renderer built on it does its own layout.

## Run it

Needs `harness/setup-blood.sh`, sway, grim, a Vulkan driver and Noto Sans CJK.

```sh
experiments/rn-blood-spike/build.sh && experiments/rn-blood-spike/run.sh
experiments/rn-blood-spike/build.sh tsan && experiments/rn-blood-spike/run.sh tsan
```

`SCALE`, `SECONDS_LOAD`, `SHOT` and `CJK_FONT` are described in `run.sh`. Under ThreadSanitizer the
NVIDIA driver crashes inside the sanitizer's allocator, so use Mesa's software driver (lavapipe) by
pointing `VK_DRIVER_FILES` at its ICD file.

ThreadSanitizer instruments only Blood's C sources and the test, not compiled Blood code or system
libraries. At a fixed scale it reports three races, none in Blood's code: one in HarfBuzz's
lock-free language list (probably a false positive) and two inside lavapipe.

## Not covered

X11, more than one window, resizing, or closing the window while another thread measures. Emoji and
right-to-left text. Fonts other than the ones `fontconfig` picked on the test machine.
