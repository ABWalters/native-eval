# Results

Checked 2026-12-25 (Exact on 2026-12-29) on one Arch Linux (Omarchy) x86-64 machine. React Native 0.88.2 / Expo SDK 58,
Exact 0.1.0 (`4cf127c6`), Rune `fe9b5cfd`, Blood 0.0.22 (early pre-alpha). See [Upgrades](#upgrades).

Later Linux measurements, with two more React Native variants and a web wrapper: [LINUX.md](LINUX.md).

## Status

| | Web | Linux | iOS |
| --- | --- | --- | --- |
| **React Native** | **Works** | **Works**, native GTK 4 (community port) | **Built**, not tried on a phone |
| **Exact** | **Works** | **Partly works**, native GTK 4 (alpha): see-through bottom bar, clipped note badge | **Built**, not tried on a phone |
| **Rune** | **Works** (large: 8.4 MB gzipped wasm) | **Works**, native window | **Built**, not tried on a phone |
| **Blood** | **Partly works**: stand-in icons, unnamed buttons, needs app and host workarounds | **Works**, native GPU window (Vulkan) | **Built**, inbox seen in the Simulator, not tried on a phone |

"Works" means the inbox and the diff render and that cell's checks pass. It does not mean the whole
flow was driven by hand in that window: see "How far each cell was checked".

On iOS, **Built** means a GitHub runner produced an unsigned arm64 device IPA. It says nothing about
whether the app runs: see [iOS](#ios).

## Screenshots

| Cell | Inbox | Diff |
| --- | --- | --- |
| React Native web | [inbox](harness/shots/react-native-web-inbox.png) | [diff](harness/shots/react-native-web-diff.png) |
| React Native Linux | [inbox](harness/shots/react-native-linux-inbox.png) | [diff](harness/shots/react-native-linux-diff.png) |
| Exact web | [inbox](harness/shots/exact-web-inbox.png) | [diff](harness/shots/exact-web-diff.png) |
| Exact Linux | [inbox](harness/shots/exact-linux-inbox.png) | [diff](harness/shots/exact-linux-diff.png) |
| Rune web | [inbox](harness/shots/rune-web-inbox.png) | [diff](harness/shots/rune-web-diff.png) |
| Rune Linux | [inbox](harness/shots/rune-linux-inbox.png) | [diff](harness/shots/rune-linux-diff.png) |
| Blood web | [inbox](harness/shots/blood-web-inbox.png) | [diff](harness/shots/blood-web-diff.png) |
| Blood Linux | [inbox](harness/shots/blood-linux-inbox.png) | [diff](harness/shots/blood-linux-diff.png) |

Linux screenshots are real windows in a private headless `sway`, with the diff opened by a real
pointer click. They are not from the Hyprland desktop session, whose screen was locked. Blood's
`sway` renders on the GPU (`WLR_RENDERER=vulkan`); the others use software rendering.

## Web download size

Production builds, gzip -9 of every file Chromium fetched on first load
([harness/web-size.mjs](harness/web-size.mjs)).

| Stack | Total | Of which fonts |
| --- | --- | --- |
| Exact | 28 KB | none bundled (system fonts) |
| Blood | 1,092 KB | 732 KB (unsubsetted TTF) |
| React Native | 1,181 KB | 787 KB |
| Rune | 8,657 KB | subset inside the Wasm |

Blood's own code is small: the Wasm module is 0.9 MB raw and 0.32 MB gzipped.

## How far each cell was checked

The checklist ([harness/checklist.mjs](harness/checklist.mjs)) is 8 inbox checks and 7 diff-screen
checks, driven by test ID.

| Cell | Automated | On the real target |
| --- | --- | --- |
| React Native web | 7 unit, 15 browser tests, checklist 15/15, type check | Headless Chromium |
| React Native Linux | 7 unit tests, type check, native build | Inbox, open a PR, Copy (clipboard read back) |
| Exact web | 10 hostless, 7 browser tests, checklist 15/15 | Headless Chromium |
| Exact Linux | `exact check linux`, 10 hostless tests, native build | Inbox, open a PR, Copy (clipboard read back) |
| Rune web | 20 tests, checklist 15/15 (headless native renderer, not wasm) | Headless Chromium: inbox and open a PR |
| Rune Linux | 20 tests, checklist 15/15 (headless renderer) | Inbox, open a PR, Copy |
| Blood web | 5 Blood tests, 2 browser tests, checklist 15/15 (headless native binary, not wasm) | Headless Chromium: inbox, open a PR, Copy; by hand-written probe: select a line, type and add a note |
| Blood Linux | 5 Blood tests, checklist 15/15 (headless mode) | Inbox, open a PR, Copy (clipboard read back), select a line |

Not checked in any Linux window: typing a note, scrolling, back. Line selection was checked only
for Blood.

## Notes per stack

### React Native

- **Linux** uses [`@curiosity26/react-native-gtk4`](https://github.com/curiosity26/react-native-gtk4)
  0.88.2 and its SVG port. It worked, so `@react-native-gtk/gtk` and a web wrapper were not tried.
- It declares React Native 0.88.1; an npm `overrides` entry lets it install beside Expo's 0.88.2.
  Its C++ host is built from 0.88.1 sources.
- Arch has no prebuilt host, so the first build compiles it from source.
- Expo modules have no Linux side. [`linux-shims/`](apps/react-native/linux-shims) replaces font
  loading, the status bar and the clipboard; `index.js` replaces Expo's entry point. Fonts come
  from [`linux/fonts.conf`](apps/react-native/linux/fonts.conf). No app component changed.

### Exact

- **Fixed:** the sixth inbox row was clipped and unreachable; a browser test now covers it.
- **Fixed for Linux:** the host refuses `box-shadow` and `text-transform`. The three shadows are now
  1 px borders **on web too**, and the eyebrow is typed in capitals.
- **Open, Linux:** the bottom bar has no background, so diff text shows through it. A `z-index`
  and a smaller radius did not help.
- **Open, Linux:** the note badge on a file header is a black pill with its number clipped at the
  left edge.
- **Copy on Linux needs keyboard focus**, which a window on a desktop has. Without it the button
  still says `Copied` and nothing is written. A headless compositor has no keyboard, so
  [`harness/window-shot.sh`](harness/window-shot.sh) adds a virtual one with `wtype`.
- **Setup is not supported upstream:** the clipboard grant makes Exact compile a presenter from a
  `linux-sdk/` folder that a source install does not have.
  [`harness/setup-exact.sh`](harness/setup-exact.sh) assembles one. From an empty cache it takes
  about 12 minutes here, most of it compiling.
- Linux adds its own title bar and Back button above the app's.
- Fonts are whatever the machine has; the app bundles none.

### Rune

- One library crate; [`main.rs`](apps/rune/src/main.rs) is the native entry and `run()` is also the
  wasm entry.
- At `42f91591` the window ignored the first pointer click after opening; at `fe9b5cfd` the first
  click opened a PR (headless `sway`). Keystrokes sent by `wtype` did not activate a row when last
  tried, at the old commit.
- The wasm is 21.1 MB raw, 8.4 MB gzip.

### Blood

Blood is a new language; 0.0.22 is early pre-alpha and promises no backward compatibility. `ui`
draws its own widgets on the GPU. The app is about 1,100 lines of Blood.

The friction listed below was found with 0.0.19. The checks and screenshots pass on 0.0.22, but
each item was not tried again.

**Good**

- Install is one checksum-verified script, user-level. Native builds take about 8 s, Wasm about 12 s.
- The Linux window looks close to the reference and took the first pointer click. The native executable is 1.4 MB, plus `libwgpu_native.so` (9 MB).
- Headless tests are built in (`ui.Scene`, `ui.FakeShell`), so the shared checklist drives the app.

**Friction, both targets**

- **The documented dependency does not build on Linux.** With `Dep { name: "ui", source: .Blood }`,
  the fetched package may not use GNU inline assembly, which `ui`'s Linux C code does, or read
  headers outside its own folder. The app is built in a workspace beside a checkout of `ui`
  ([harness/stage-blood.sh](harness/stage-blood.sh)).
- `wgpu-native` is expected in `/usr/local`. The documented user-level route is a C compiler wrapper
  set in `BLOOD_CC`; it works, with no root.
- No rich text: syntax colouring is a row of text nodes, so the app wraps code itself.
- No letter spacing or line height, so large headings run wider than the reference.
- The note field is **single line**, against the spec: the multi-line `v.editor` needs an app-owned
  shared document and routed edits, which was not attempted.
- No way to embed a file, so fixtures and tokens are turned into Blood source
  ([harness/gen-blood.mjs](harness/gen-blood.mjs)).
- No test IDs. The app marks nodes with `v.describe`, which is really an accessibility value.

**Linux**

- Needs Vulkan. There was no usable adapter in a software-rendered compositor on this NVIDIA machine.
- `ui.run` hides its window handle, so reaching the clipboard means running the window loop yourself.
- Per Blood's docs, no screen reader support and no input method under Wayland.
- Fonts come from Fontconfig's `sans-serif` and `monospace`;
  [`linux/fonts.conf`](apps/blood/linux/fonts.conf) points them at Inter and JetBrains Mono.

**Web** (`ui.web` 0.0.22)

- **Text never wraps** and is squeezed to an estimated width. The app breaks headings and note text
  itself, from a guessed character width.
- **Icons are not drawn:** canvas strokes, triangles and icons reach the browser and are ignored.
  The app shows text characters instead.
- **Buttons have no accessible names**, so browser tests tap by position.
- No clipboard and no launch options. The build patches the host's JavaScript in five places
  ([harness/build-blood-web.sh](harness/build-blood-web.sh)) and adds one Wasm export for Copy;
  a patch that stops matching fails the build.
- Fonts are hard-coded to system fonts (patched).
- Headless Chromium has no WebGPU, so only the Canvas 2D fallback was seen.

## Upgrades

2026-12-25, everything moved to its latest release or commit, except as noted. "Checks" means the
cell's `just test`.

| What | From → to | What happened |
| --- | --- | --- |
| Blood and `ui` | 0.0.19 → 0.0.22 | No app change. The React + Blood host's backport of an idle-redraw fix is in the release, so it was deleted. |
| Exact | `c91cb6c4` → `a4f99825` (1,638 commits) | No app change. Its build now needs Bun. The three open Linux bugs below are still there. Linux files grew from 86 to 96 MB. |
| Rune | `42f91591` → `fe9b5cfd` (2,505 commits) | One check failed: a button with its own accessibility label now hides its text from the accessibility tree, so "Copied" was no longer announced. The label now follows the state. The first click is no longer ignored. Linux files grew from 54 to 66 MB, inbox memory from 88 to 97 MiB. |
| Tauri | 2.x lockfile → 2.13.1 | No change needed. |
| Expo, React Native GTK port | `expo` 58.1.4 → 58.1.5, port 0.88.2 → 0.88.3 | No change needed. The port still declares React Native 0.88.1. |
| QuickJS-ng | 0.18.0 → 0.19.0 | No change needed. |
| Test and build tools | Playwright 1.66.1, esbuild 0.28, TypeScript 7.1 (React desktop only), RN CLI 21, `wasm-bindgen` 0.2.131 | No change needed. |

2026-12-29, Exact only:

| What | From → to | What happened |
| --- | --- | --- |
| Exact | `a4f99825` → `4cf127c6` (3,061 commits) | No app change. Seven compiler warnings where there were five. The see-through bar and clipped badge are still there, and Linux still refuses `box-shadow` and `text-transform`, now naming the file and line of each. Linux now draws `font.mono` in a monospace face. Linux files grew from 96 to 111 MB; web went from 31 to 28 KB gzip. |

**Held back**

- **Tauri 3** is an alpha, so the baseline stays on stable 2.x. When tried (3.0.0-alpha.7), it compiled
  unchanged and crashed at launch until a runtime crate was added and passed to the builder.
- **Expo SDK 59** is a [beta](https://expo.dev/changelog/sdk-59-beta) with React Native 0.89, and the
  GTK port has no 0.89. React 19.3.1, React Native Web 0.22, `react-native-svg` 15.16.2 and
  TypeScript 7 stay out of the Expo app for the same reason: SDK 58 does not list them.
- **`wgpu-native`** v29.0.1.1 is still the latest release. See [LINUX.md](LINUX.md) on the patch.
- **iOS** builds of Rune and Blood still use the old pins in
  [`ios.yml`](.github/workflows/ios.yml), which this upgrade did not touch.

## iOS

Built on 2026-12-23 and 24 by [`.github/workflows/ios.yml`](.github/workflows/ios.yml), on
GitHub's standard macOS runners. No Mac of our own, no signing secrets.

| Stack | How it is built | IPA | Job time |
| --- | --- | --- | --- |
| React Native | `expo prebuild`, CocoaPods, `xcodebuild` without signing | 10.5 MB | 11 min |
| Exact | built from Exact's source with `exact-apple-tool build device core` | 3.1 MB | 32 min |
| Rune | `cargo build` for the device, then Rune's own `scripts/ios-app` | 15.7 MB | 10 min |
| Blood | a static library, linked with `clang` to Blood's UIKit host; no Xcode project | 0.9 MB | 7 min |

Job times are single runs with whatever was cached (Exact's had no cache). Waiting for a runner took longer than
building: GitHub cancelled many macOS jobs, `xcode-27` most often, after 15 minutes without one.

**Not checked:** nothing was run on a phone. Only Blood was launched at all (in the Simulator, inbox
only). Taps, scrolling, typing with the keyboard up, Copy, safe areas and dark mode are all open for
the other three, and everything past the inbox is open for Blood.

- **React Native** adds `react-native-safe-area-context`, with a stand-in on Linux. The GTK packages
  declare themselves Linux only, so the Mac install needs `npm ci --force`.
- **Exact** cannot use a prebuilt host, because the clipboard grant needs its own link. Its plain
  `build device` wants `prebuild device` first, every variant of the iOS library, which was still
  compiling after 73 minutes; `core` builds only this app's. Safe areas come from CSS variables.
  The home-screen name comes from the top-level `name` in `app.json`, not `app.name`.
- **Rune** reads safe areas and the keyboard height in the view. The workflow adds one Info.plist
  key so iOS dark mode does not draw a white status bar on the white app.
- **Blood** needed the most work. It ships a UIKit host but no example of the four C functions that
  host calls, so [`apps/blood/ios`](apps/blood/ios) has them, plus `main.m` and the Info.plist. The
  host has no clipboard (one call is patched in) and its event route drops typed text, so typed text
  replaces the note's draft whole: expect the cursor to be wrong. The keyboard stays up while the
  composer is open and may cover it until you scroll. Fonts are the system's.

## Earlier results

[harness/evidence/](harness/evidence/README.md): two rounds of agent-built scores (React Native
ranked first, Rune second, Exact third), web performance and videos. Those measured the apps before
this consolidation, on the web and headless only.
