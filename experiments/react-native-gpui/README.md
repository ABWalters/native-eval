# Experiment: react-native-gpui on Linux

The PR review app and the stress screens of [spec/stress.md](../../spec/stress.md) on
[react-native-gpui](https://github.com/streetwriters/react-native-gpui), a third-party, alpha
React Native platform drawn by GPUI.

**All four pass marks are met.** One clear weakness: the 20,000-line diff scrolls at 32 frames/s,
where GTK, Rune and Blood reach 62.

| Pass mark | Result | Evidence |
| --- | --- | --- |
| No edits to app screens (module stand-ins allowed) | **Pass**, on React Native 0.87, not the app's 0.88 | `App.tsx` and `src/` are byte-identical to `apps/react-native` |
| Open a PR, type a note, copy it | **Pass** | [flow.py](flow.py): clipboard read back with the typed note, including `Üß` |
| At least 55 frames/s on the long list, and jump to end works | **Pass**: 62.1 frames/s, 29 ms | 10,000 rows, 5 runs: 59.7 to 62.3 frames/s, jump 28 to 42 ms |
| Median tap delay under 40 ms | **Pass**: 22.8 ms (p95 30.8) | busy screen, 5 runs: medians 21.2 to 23.5 ms, none missed |

| Inbox | Diff | After Copy |
| --- | --- | --- |
| ![inbox](shots/inbox.png) | ![diff](shots/diff.png) | ![copied](shots/copied.png) |

## Versions

- **The app is on React Native 0.88.2. This build is on 0.87.1** with React 19.2.3 (not 19.3.0) and
  `react-native-svg` 15.15.3 (not 15.16.0).
- The published packages are `@react-native-gpui/*` `0.87.0-alpha` and need React Native 0.87. The
  upstream default branch had moved on to 0.89. Neither matches 0.88, and 0.89 was not tried.
- The unrelated npm package named `react-native-gpui` is not this project.

## What was added to make the app run

- The four Expo stand-ins that the GTK build already uses ([linux-shims](../../apps/react-native/linux-shims)).
- [fonts.py](fonts.py): copies of the fonts whose family names are the app's names
  (`Inter_500Medium`). The GTK build does the same job with a Fontconfig file.
- `@react-native-gpui/svg`, the adapter that draws the icons.
- A small desktop host from the CLI's template ([desktop/](desktop)), with a 390x844 window.

## Comparison

Measured with the code in [harness/](../../harness): private headless `sway` at 60 Hz, NVIDIA
RTX 2070, medians of 5 runs. "Control" rows were measured in the same session from binaries built
earlier. "Published" rows are from `STRESS.md` on the `stress/results` branch.

### 10,000-row list

| Stack | First rows ms | Frames/s | p95 frame ms | Gaps over 25 ms | Jump to end ms | Memory MiB (start → after scroll) | GPU MiB |
|---|--:|--:|--:|--:|--:|--:|--:|
| **GPUI** | 297 | 62 | 16 | 1 | 29 | 142 → 210 | 37 |
| React Native GTK, control | 359 | 62 | 16 | 1 | 40 | 171 → 207 | 12 |
| Rune, control | 50 | 62 | 16 | 0 | 22 | 114 → 131 | 19 |
| Blood, control | 466 | 62 | 16 | 0 | 3 | 71 → 75 | 201 |
| React+Rune, published | 1,756 | 62 | 16 | 0 | fails | 623 → 688 | 17 |
| React+Blood, published | 271 | 46 | 32 | 71 | 53 | 117 → 102 | 201 |

### 20,000-line diff

| Stack | First rows ms | Frames/s | p95 frame ms | Gaps over 25 ms | Jump to end ms | Memory MiB (start → after scroll) | GPU MiB |
|---|--:|--:|--:|--:|--:|--:|--:|
| **GPUI** | 303 | **32** | 32 | 152 | 60 | 196 → 270 | 37 |
| React Native GTK, control | 685 | 62 | 16 | 1 | 94 | 287 → 307 | 10 |
| Rune, control | 71 | 62 | 16 | 0 | 20 | 147 → 153 | 19 |
| Blood, control | 470 | 62 | 16 | 0 | 6 | 90 → 94 | 201 |
| React+Rune, published | 3,236 | 51 | 33 | 55 | fails | 963 → 1,077 | 17 |
| React+Blood, published | 306 | 34 | 65 | 85 | 86 | 138 → 126 | 201 |

Why GPUI is slow here was not investigated.

### Busy screen

| Stack | Tap ms (median / p95) | Key ms (median / p95) | Row updates/s | Memory MiB | GPU MiB |
|---|--:|--:|--:|--:|--:|
| **GPUI** | 23 / 31 | 23 / 32 | 30 | 126 | 37 |
| React Native GTK, control | 24 / 36 | 30 / 41 | 30 | 137 | 8 |
| Rune, control | 27 / 35 | 11 / 19 | 30 | 110 | 19 |
| Blood, control | 13 / 29 | 12 / 25 | 30 | 82 | 201 |
| React+Rune, published | 33 / 42 | 33 / 41 | 30 | 111 | 19 |
| React+Blood, published | 89 / 115 | 89 / 124 | 30 | 84 | 201 |

### The review app itself

[measure.py](measure.py) runs `harness/bench.py`'s method. Other rows are from
[LINUX.md](../../LINUX.md).

| Stack | Shipped files: raw / stripped / gzip (MB) | Startup: median / p95 (ms) | Memory PSS: inbox / diff (MiB) | GPU: inbox / diff (MiB) | Idle CPU % |
| --- | --- | --- | --- | --- | --- |
| **GPUI** | 199 / 61.4 / 25.5 | 289 / 321 | 134 / 154 | 37 / 37 | 0.1 |
| React Native GTK | 45.9 / 27.7 / 8.0 | 645 / 661 | 224 / 243 | 8 / 13 | 0.0 |
| React+Rune | 69.5 / 55.0 / 24.6 | 70 / 77 | 124 / 139 | 19 / 19 | 0.0 |
| React+Blood | 16.0 / 13.4 / 5.5 | 237 / 254 | 94 / 108 | 201 / 203 | 0.0 |

GPUI's raw size includes line tables, which the template keeps in release builds.

## Friction

- **No published build for React Native 0.88.**
- **`init-desktop` fails on an Expo app.** It bundles the app as its last step, Expo modules do not
  resolve, and it rolls back every file. The template was applied with its `scaffoldDesktop`
  function instead.
- **A menu bar is drawn inside the window on Linux** (26 px). `menu_bar(false)` hides it but leaves
  an empty 26 px strip. `RN_GPUI_MENU_BAR=native` removes both.
- **No font aliases** without a font loader module, hence `fonts.py`.
- **Cost of a build:** about 5 minutes clean, a 3 GB target directory and a 1.5 GB runtime cache.
  It downloads a prebuilt C++ runtime (72 MB) and the Hermes engine from the project's GitHub
  releases. The runtime is checked against a SHA-256 in the package. **The Hermes zip is not
  checked.** No package ran an npm install script.
- **Looks:** close to the web app. The floating bottom bar has no visible shadow, and large titles
  are wider than in the web and GTK builds. Causes not checked.
- The log shows `Could not parse OutlineStyle:none`.

Good: the first release build compiled with no code change, and the screens, taps, typing and
clipboard worked on the first try.

## Run it

Needs Rust 1.98+, CMake, Node 22+, `uv`, and `sway`, `grim`, `wtype`, `wl-paste` for the checks.
Builds go to `~/.cache/native-eval/gpui` (and `~/.cache/react-native-gpui`).

```sh
x=experiments/react-native-gpui
$x/stack.sh run gpui app                  # open the app on your own display (not tried there)
$x/stage.sh app && $x/flow.py             # the flow check, headless
$x/measure.py                             # size, startup, memory, idle CPU
for s in list diff busy; do $x/stage.sh $s; done
$x/stress.py                              # raw numbers: results/
```

The stress screens are read with `git show` from a pinned commit of the `stress/apps` branch, so
that branch must be fetched.

## Not verified

- Anything on a real display or desktop session (Hyprland): smoothness, tearing, HiDPI, fractional
  scaling, X11.
- Input methods (CJK composition), screen reader, drag to select text, window resizing.
- In the review app: scrolling by hand, the Ask toggle, Edit, Viewed, collapsing, other PRs. The
  shared behaviour checklist was not run (no driver for this stack).
- React Native 0.89, Loom (upstream's other renderer), packaging, macOS and Windows.
- Why the diff scrolls slowly, and cold start.
- Other sessions were working on the machine during the runs (load average 2 to 6).
