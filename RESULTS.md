# Results

Measured 2026-12-23 on one Arch Linux (Omarchy) x86-64 machine. React Native 0.88.2 / Expo SDK 58,
Exact 0.1.0 (`c91cb6c4`), Rune `42f91591`, Blood 0.0.19 (early pre-alpha).

## Status

| | Web | Linux | iOS |
| --- | --- | --- | --- |
| **React Native** | **Works** | **Works**, native GTK 4 (community port) | Not tried here |
| **Exact** | **Works** | **Partly works**, native GTK 4 (alpha): see-through bottom bar, Copy does not reach the clipboard | Not tried here |
| **Rune** | **Works** (large: 7.4 MB gzipped wasm) | **Works**, native window | Not tried here |
| **Blood** | **Partly works**: stand-in icons, unnamed buttons, needs app and host workarounds | **Works**, native GPU window (Vulkan) | Not tried: needs a Mac |

"Works" means the inbox and the diff render and that cell's checks pass. It does not mean the whole
flow was driven by hand in that window: see "How far each cell was checked".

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
| Exact | 54 KB | none bundled (system fonts) |
| Blood | 1,080 KB | 732 KB (unsubsetted TTF) |
| React Native | 1,178 KB | 787 KB |
| Rune | 8,013 KB | 447 KB |

Blood's own code is small: the Wasm module is 0.9 MB raw and 0.32 MB gzipped.

## How far each cell was checked

The checklist ([harness/checklist.mjs](harness/checklist.mjs)) is 8 inbox checks and 7 diff-screen
checks, driven by test ID.

| Cell | Automated | On the real target |
| --- | --- | --- |
| React Native web | 7 unit, 15 browser tests, checklist 15/15, type check | Headless Chromium |
| React Native Linux | 7 unit tests, type check, native build | Inbox, open a PR, Copy (clipboard read back) |
| Exact web | 10 hostless, 7 browser tests, checklist 15/15 | Headless Chromium |
| Exact Linux | `exact check linux`, 10 hostless tests, native build | Inbox, open a PR, Copy (failed) |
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
- **Open, Linux:** the note badge on a file header is a blank black pill; its number is clipped.
- **Open, Linux:** Copy shows `Copied` but the clipboard stays empty. Cause not found.
- **Setup is not supported upstream:** the clipboard grant makes Exact compile a presenter from a
  `linux-sdk/` folder that a source install does not have.
  [`harness/setup-exact.sh`](harness/setup-exact.sh) assembles one; it repeats the steps used here
  but has not been run from scratch.
- Linux adds its own title bar and Back button above the app's.
- Fonts are whatever the machine has; the app bundles none.

### Rune

- One library crate; [`main.rs`](apps/rune/src/main.rs) is the native entry and `run()` is also the
  wasm entry.
- The window ignores the first pointer click after opening (seen in headless `sway`; not checked
  on Hyprland). Keystrokes sent by `wtype` did not activate a row.
- The wasm is 19.6 MB raw, 7.4 MB gzip.

### Blood

Blood is a new language; 0.0.19 is early pre-alpha and promises no backward compatibility. `ui`
draws its own widgets on the GPU. The app is about 1,100 lines of Blood.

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

**Web** (`ui.web` 0.0.19)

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

**What iOS would need** (not built)

- A Mac with Xcode. Blood builds `ios-arm64` and `ios-sim-arm64` only as static libraries.
- App-side C exports (`blood_ios_open`, `_event`, `_snapshot`, `_close`) and their generated header.
  Blood ships the UIKit side (`pkg/ui/ios/BloodViewController.m`, used with `mac/metal_mac.m`) but
  no example of these exports.
- An Xcode project that links them, bundles the fonts and signs the app.

## Earlier results

[harness/evidence/](harness/evidence/README.md): two rounds of agent-built scores (React Native
ranked first, Rune second, Exact third), web performance and videos. Those measured the apps before
this consolidation, on the web and headless only.
