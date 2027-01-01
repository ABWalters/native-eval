# Linux measurements and working notes

The same app, seven ways. `react-blood` and `react-rune` are the React Native screens drawn by
[another GUI layer](apps/react-desktop); `tauri` is the [web wrapper baseline](apps/tauri).

## Measurements

Measured 2026-12-25 on one Arch Linux x86-64 machine: Intel i7-14700, NVIDIA RTX 2070 (driver
620.85), headless `sway` with the Vulkan renderer, one 390x844 window.

```sh
harness/bench.py          # builds every stack, then measures; about 30 minutes
```

| Stack | Shipped files: raw / stripped / gzip (MB) | Startup: median / p95 (ms) | Memory PSS: inbox / diff (MiB) | GPU memory: inbox / diff (MiB) | Idle CPU (% of a core) |
| --- | --- | --- | --- | --- | --- |
| React Native | 45.9 / 27.7 / 8.0 | 645 / 661 | 224 / 243 | 8 / 13 | 0.0 |
| Exact ¹ | 110.6 / 62.5 / 17.1 | 204 / 234 | 107 / 127 | 8 / 14 | 0.0 |
| Rune | 65.6 / 52.2 / 23.5 | 54 / 60 | 97 / 101 | 19 / 19 | 0.0 |
| Blood | 10.8 / 9.2 / 3.6 | 408 / 431 | 66 / 72 | 201 / 201 | 0.3 |
| React + Blood | 16.0 / 13.4 / 5.5 | 237 / 254 | 94 / 108 | 201 / 203 | 0.0 |
| React + Rune | 69.5 / 55.0 / 24.6 | 70 / 77 | 124 / 139 | 19 / 19 | 0.0 |
| Tauri | 12.3 / 8.1 / 3.4 | 476 / 529 | 289 / 310 | 39 / 41 | 0.0 |

¹ Exact's sizes are for `4cf127c6`; its startup and memory are from the older `a4f99825`, measured
with the rest of the table. Measured side by side on 2026-12-29, the two commits start equally fast
and `4cf127c6` uses 4% more memory (PSS). That day both read far higher than here (about 650 ms and
190 MiB on the inbox), for a reason we did not find, so those figures are not in the table.

With a patched `wgpu-native` (below), same method:

| Stack | GPU memory: inbox / diff (MiB) | Startup median (ms) | Memory PSS: inbox (MiB) |
| --- | --- | --- | --- |
| Blood | 29 / 25 | 419 | 66 |
| React + Blood | 25 / 27 | 238 | 95 |

**Method**

- *Shipped files* are what you would copy to a machine that already has the system libraries: the
  executables, libraries built or downloaded by us, scripts and bundled assets. Gzip is level 9,
  file by file, after stripping.
- *Not counted:* system libraries. Tauri needs WebKitGTK 4.1 (137 MiB installed) and GTK 3
  (53 MiB); React Native and Exact need GTK 4 (54 MiB). Fonts that a stack finds through
  Fontconfig rather than ships are not counted either.
- *Startup* is process launch until the inbox's text shows in a screen capture: 30 runs, warm
  caches. Each capture takes a few milliseconds, which limits the precision. Cold start was not
  measured.
- *Memory* and *GPU memory* are medians of 5 runs over the app's whole process tree, 6 s after the
  inbox shows and 4 s after a tap opens PR #12. PSS shares each shared page between its users. GPU
  memory is what `nvidia-smi` lists per process; the compositor is not counted.
- *Idle CPU* is the median of three 30 s windows.

## What the numbers mean

- **Every stack is idle when idle:** none used more than 0.3% of a core.
- **Rune starts fastest** (about 55 ms, 70 ms with React on top). React Native's GTK port is the
  slowest at about 645 ms, and the web wrapper is next at 475 ms.
- **The custom hosts use far less memory** than React Native's port or the web wrapper: 66 to
  124 MiB on the inbox against 224 and 289.
- **Tauri's small download depends on the system's WebKitGTK**, which is much larger than any app
  here.
- **Blood's 200 MiB of GPU memory is a default in `wgpu-native`, not in the app.** `wgpu-native`
  v29.0.1.1 gives no way to ask for the low-memory allocator, so
  [`harness/wgpu-low-memory.patch`](harness/wgpu-low-memory.patch) adds an environment switch.
  `wgpu-native`'s main branch now has its own memory
  setting ([#619](https://github.com/gfx-rs/wgpu-native/pull/619)), not yet released; `ui` 0.0.22
  does not set it, and the patch does not apply to main. Build it from that tag, then run
  `WGPU_LIB_DIR=<dir with the library> WGPU_MEM=usage harness/bench.py blood react-blood`.
  Effects on drawing speed were not measured.
- **The React rows are not a measure of React's cost alone.** The `rune` and `blood` apps are
  separate implementations of the screens. For example, React + Blood starts faster than the Blood
  app, and we do not know why.
- **One machine, one small app.** Frame rate, scrolling smoothness and battery use: **unknown**.

## How each one is to work with

"Unknown" means we did not try it or did not measure it.

### Setup, rebuild and testing

| Stack | Setup on Linux | Edit to rebuilt app | Tests used here |
| --- | --- | --- | --- |
| React Native | npm, GTK 4 toolchain; first build compiles React Native's C++ core | 1.4 s | Vitest, Playwright on web; none drive the Linux window |
| Exact | own setup script (needs Bun) that assembles a missing SDK folder | 1.0 s | `exact test` without a window, Playwright on web |
| Rune | Rust, a clone of Rune | 3.0 s | `cargo test` with a headless renderer |
| Blood | pinned installer, `wgpu-native`, compiler wrapper, a workspace beside `ui` | 0.9 s | built-in headless scene |
| React + Blood | Blood's setup plus npm | 4.1 s (rebuilds the host too) | shared checklist on the React side; 4 host draw tests |
| React + Rune | Rust plus npm | 0.2 s | shared checklist on the React side; no host tests |
| Tauri | Rust, npm, WebKitGTK and GTK 3 development packages | 7.9 s (web export, then Rust) | none of its own |

The rebuild is the inbox heading changed and changed back, timed by
[`harness/rebuild-time.py`](harness/rebuild-time.py): a median of four builds, with warm caches.
It is a release build each time, not a dev server or hot reload, which would change the picture for
React Native and Tauri. Clean builds were not measured the same way. For scale: `react-rune` built
from an empty Cargo target directory in under 2 minutes, Tauri in under 1.

### Reach and friction

| Stack | Web | iOS | Linux | Main friction seen |
| --- | --- | --- | --- | --- |
| React Native | yes | unsigned IPA builds | community GTK 4 port | Expo modules need Linux stand-ins; the port declares a different React Native patch version |
| Exact | yes, smallest download | unsigned IPA builds | alpha host, partly works | Linux refuses some CSS features; diff text shows through the bottom bar |
| Rune | yes, large wasm | unsigned IPA builds | works | pre-release, pinned to a commit |
| Blood | partly | unsigned IPA builds | works | pre-alpha language and library; several workarounds |
| React + Blood | no (use React Native) | not built | works | you own the renderer and the host |
| React + Rune | no (use React Native) | not built | works, plainer | `rune-embed` cannot express part of the design |
| Tauri | it is the web app | unknown | works | needs the system's WebKitGTK |

iOS "builds" means a device IPA came out of CI; see [RESULTS.md](RESULTS.md#ios) for what that
does and does not show.

### Debugging

We fixed real bugs only in the two React desktop stacks, so this is all we can report:

- The wire between React and the host is JSON lines. Logging it with `tee` showed quickly whether a
  bug was in React or in the host.
- There is no React DevTools, inspector or source map wired up. `console.log` goes to stderr.
- Blood's compile errors name the file, line and reason. A host with no GPU adapter printed the
  error for ever instead of exiting until we added a check.
- Debugging tools in the other five stacks: **unknown**.

## Reusing React Native code

| | React Native's own port | React + Blood | React + Rune |
| --- | --- | --- | --- |
| App code changed for Linux | none | none | none |
| Extra code to keep | 4 module stand-ins, a CMake host | about 700 shared lines, 850 of Blood | about 700 shared lines, 55 of Rust |
| What it looks like | as the web app | close | plainer: no syntax colour or dividers |

So far the community GTK port gives the most React Native for the least code of our own. The
custom hosts buy a smaller and faster app, and you pay for every React Native feature the screens
start to use. That conclusion rests on one small app with two screens.
