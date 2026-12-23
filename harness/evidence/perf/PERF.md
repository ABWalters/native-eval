# Web performance: Expo (A) vs Exact (B) vs Rune wasm (C)

## Summary

Measured 2026-12-22 on headless desktop Chromium. One reference screen per arm, 5 runs, medians.

| | A Expo web | B Exact web | C Rune wasm |
|---|---:|---:|---:|
| Transfer, brotli (unthrottled) | 896 KB | 24 KB | 5.4 MB |
| Build output, raw / gzip -9 / brotli (MB) | 4.49 / 1.18 / 0.92 | 0.12 / 0.029 / 0.024 | 21.4 / 8.1 / 5.7 |
| First diff line, unthrottled | 189 ms | 58 ms | 419 ms |
| First diff line, CPU 4x + Slow 4G | 5.6 s | 0.22 s | 28.3 s |
| Tap line to selected, unthrottled / throttled | 57 / 72 ms | 40 / 45 ms | 72 / 339 ms |
| Long tasks, throttled | 413 ms | 0 ms | 1189 ms |
| JS heap after load | 10.0 MB | 1.7 MB | 2.9 MB (excludes wasm memory) |

## Interpretation

- **B is the smallest and fastest here.** It ships prerendered HTML plus about 9 KB of JS, so the
  diff is visible before any large download. Part of its size lead is that it downloads no fonts.
- **A is fine on a fast network.** On Slow 4G it waits about 5.6 s; fonts (603 KB) are two thirds of
  its transfer and JS (292 KB) the rest.
- **C is limited by the download.** The app wasm is 19.6 MB raw, 7.4 MB gzip, 5.1 MB brotli, which
  alone takes about 26 s at 1.6 Mbps. Once loaded it is usable, but on the CPU renderer with 4x
  throttle taps take about 0.35 s and scrolling drops frames (p95 50 ms).
- This is a default Rune release build. `--size` and `wasm-opt` were not tried, so C's size is not
  a floor.

### Run 1: no throttling (median of 5 runs)

| Metric | A Expo web | B Exact web | C Rune wasm |
|---|---:|---:|---:|
| Requests | 8 | 3 | 18 |
| Transferred (compressed) KB | 896 | 24 | 5513 |
| Decoded (raw) KB | 4375 | 121 | 20670 |
| JS KB (wire) | 292 | 8.6 | 122 |
| Wasm KB (wire) | n/a | n/a | 5046 |
| Fonts KB (wire) | 603 | n/a | 344 |
| FCP ms | 172 | 44.0 | 44.0 |
| LCP ms | 172 | 44.0 | 44.0 |
| DOMContentLoaded ms | 121 | 14.1 | 25.7 |
| Load ms | 122 | 14.8 | 25.9 |
| First diff line ms | 189 | 58.3 | 419 |
| JS heap used MB | 10.0 | 1.7 | 2.9 |
| DOM nodes | 658 | 416 | 103 |
| Long tasks total ms | 87.0 | 0.0 | 316 |
| Long tasks max ms | 87.0 | 0.0 | 160 |
| Long task count | 1 | 0 | 3 |
| Tap line -> selected ms | 56.7 | 40.2 | 72.3 |
| Tap line, Event Timing ms | 32.0 | 16.0 | 24.0 |
| Tap Note -> composer ms | 53.4 | 43.6 | 87.8 |
| Tap Note, Event Timing ms | 32.0 | 20.0 | 48.0 |
| Scroll frame median ms | 16.7 | 16.7 | 16.7 |
| Scroll frame p95 ms | 16.8 | 16.8 | 16.8 |
| Scroll frame max ms | 16.8 | 16.8 | 16.8 |
| Scroll frames >25ms | 0.0 | 0.0 | 0.0 |
| Scroll frames >50ms | 0.0 | 0.0 | 0.0 |
| Scroll frames total | 152 | 154 | 199 |

### Run 2: CPU 4x + Slow 4G (median of 5 runs)

| Metric | A Expo web | B Exact web | C Rune wasm |
|---|---:|---:|---:|
| Requests | 8 | 3 | 15 |
| Transferred (compressed) KB | 896 | 24 | 5168 |
| Decoded (raw) KB | 4375 | 121 | 19802 |
| JS KB (wire) | 292 | 8.6 | 122 |
| Wasm KB (wire) | n/a | n/a | 5046 |
| Fonts KB (wire) | 603 | n/a | n/a |
| FCP ms | 5568 | 220 | 176 |
| LCP ms | 5568 | 220 | 176 |
| DOMContentLoaded ms | 2172 | 260 | 1175 |
| Load ms | 2174 | 260 | 1175 |
| First diff line ms | 5569 | 219 | 28261 |
| JS heap used MB | 10.0 | 1.6 | 2.9 |
| DOM nodes | 658 | 416 | 103 |
| Long tasks total ms | 413 | 0.0 | 1189 |
| Long tasks max ms | 349 | 0.0 | 614 |
| Long task count | 2 | 0 | 4 |
| Tap line -> selected ms | 72.0 | 44.8 | 339 |
| Tap line, Event Timing ms | 64.0 | 16.0 | 80.0 |
| Tap Note -> composer ms | 44.6 | 42.8 | 364 |
| Tap Note, Event Timing ms | 48.0 | 16.0 | 80.0 |
| Scroll frame median ms | 16.7 | 16.7 | 16.7 |
| Scroll frame p95 ms | 16.7 | 16.7 | 50.0 |
| Scroll frame max ms | 16.8 | 16.8 | 50.1 |
| Scroll frames >25ms | 0.0 | 0.0 | 75.0 |
| Scroll frames >50ms | 0.0 | 0.0 | 3.0 |
| Scroll frames total | 150 | 151 | 157 |

## Method

- Production builds: A `npx expo export --platform web`; B `exact --static-web build . --out <dir>`;
  C Rune `scripts/web-build.sh pocket-review-web` (release, opt-level s, thin LTO) from
  `arms/c-rune/web-spike`, rune rev `42f9159`, wasm-bindgen 0.2.130.
- One static server (`perf/serve.mjs`) for all arms, brotli q11 on every compressible file, no cache,
  localhost. `perf/sizes.mjs` measures the build folders (all files, including ones never fetched).
- Playwright, `chrome-headless-shell`, 390x844, DPR 3, mobile and touch, fresh browser per run.
  Run 2 adds 4x CPU throttle and Slow 4G (1.6 Mbps down, 750 kbps up, 150 ms RTT) through CDP.
- First diff line: the line 1 element is in the viewport, plus two animation frames.
- Tap latency: `pointerdown` to the selected / composer element existing, plus two animation frames.
- Scroll: three wheel passes, frame times from `requestAnimationFrame`.
- The scripts below were removed in the restructure; they are in git history.
- Reproduce: serve the three folders on the ports in `perf/lib.mjs`, then `perf/run-all.sh`,
  `node perf/summarize.mjs`. Raw data: `perf/raw/`, `perf/results.json`, `perf/sizes.json`.
- Lighthouse was not installed, so there are no Lighthouse scores.

## Caveats

- A desktop CPU, even throttled 4x, is not a phone. No device was tested.
- One small app per arm, written by different agents; this does not rank the frameworks in general.
- **Fonts differ.** A downloads its fonts. B names Inter and JetBrains Mono and relies on the device
  having them, else falls back. C embeds a font subset in the wasm and fetches three full Inter
  faces (344 KB brotli) after the first frame. Those fetches did not show up in the throttled runs;
  the cause was not checked, so C's throttled transfer total is lower than its unthrottled one.
- **C's FCP and LCP are the "Loading…" text**, not the app. Use "First diff line" for C.
- **C draws on a canvas.** "First diff line", tap latency and DOM node count read its hidden
  accessibility DOM, which may not paint in the same frame as the canvas.
- C ran on Rune's CPU renderer: no WebGPU adapter headless, and with `--enable-unsafe-webgpu` Rune
  rejects the SwiftShader software adapter. A real GPU should change C's interaction and scroll
  numbers, but not its download.
- B's first line is prerendered HTML and can appear slightly before its JS is attached.

## iPhone Safari

C is likely to work, but this is not tested on a device. Safari on iOS 26 and later has WebGPU on by
default ([WebKit](https://webkit.org/blog/17333/webkit-features-in-safari-26-0/),
[caniuse](https://caniuse.com/webgpu)). Older iOS should get the CPU renderer used here. WebGPU needs
HTTPS. The main risks are the 5 MB download and text input on a canvas.
