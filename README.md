# native-eval

One small app built four times, to compare native app development on **web, iOS and Linux**:
[React Native (Expo)](apps/react-native), [Expo Exact](apps/exact),
[Rune](apps/rune) (a Rust UI framework) and [Blood](apps/blood) (the `ui` library of the
[Blood language](https://blood-lang.org)). Current state: [RESULTS.md](RESULTS.md). Long lists and busy
screens under load: [STRESS.md](STRESS.md).

The app is a pull request inbox: open a PR, read its diff, tap lines, add a note, copy the notes
as text. All data is made up; nothing talks to a server.

## Run

```sh
just run  <stack> <target>   # open it
just test <stack> <target>   # that cell's checks
just shot <stack> <target>   # screenshots into harness/shots/
```

`<stack>` is `react-native`, `exact`, `rune` or `blood`; `<target>` is `web` or `linux`. iOS is built
on GitHub Actions: see below.

`<stack>` can also be `react-blood` or `react-rune` (Linux only): the React Native app's own screens
drawn by Blood or Rune. See [apps/react-desktop](apps/react-desktop). `tauri` (Linux only) wraps the React
Native web build as a [baseline](apps/tauri). Measurements of all seven: [LINUX.md](LINUX.md).

## iOS

[`.github/workflows/ios.yml`](.github/workflows/ios.yml) builds one **unsigned** arm64 device IPA
per stack, with no Mac of your own and no signing secrets. A push to a branch builds the stacks
whose `apps/<stack>/` changed, or that the newest commit message names as `[ios:<stack>]` or
`[ios:all]`. Once the workflow is on `main`, it can also be run by hand:

```sh
gh workflow run ios.yml -f stack=all
gh run download <run-id> -n pr-<stack>-ipa
```

Sideload an IPA with [iloader](https://github.com/nab138/iloader), which signs it with your Apple
account.

| Stack | Name on the phone | Bundle id |
| --- | --- | --- |
| React Native | PR RN | `dev.abwalters.nativeeval.rn` |
| Exact | PR Exact | `dev.abwalters.nativeeval.exact` |
| Rune | PR Rune | `dev.abwalters.nativeeval.rune` |
| Blood | PR Blood | `dev.abwalters.nativeeval.blood` |

A free Apple account keeps at most **3 sideloaded apps** on a phone, so the four cannot be
installed side by side. Its signatures also expire after 7 days.

## Layout

- `spec/`: what to build (`SPEC.md`, `inbox.md`), design tokens, fixtures and reference images.
  All four apps read the same fixtures and tokens; they share no runtime code.
- `apps/`: one app per stack.
- `harness/`: the scripts behind the `justfile`, the cross-stack checklist, image comparison,
  screenshots, and `evidence/` from earlier evaluations.

## Setup (Linux, no sudo)

Tools and build output live in `~/.cache/native-eval` (override with `NATIVE_EVAL_CACHE`).

| Needed for | Install |
| --- | --- |
| Everything | Node 22+, Rust, `just`, `uv`, Playwright's Chromium (`npx playwright install chromium`) |
| Linux screenshots | `sway`, `grim`, `wl-clipboard`; `wtype` to give the window keyboard focus, which Exact needs to copy |
| React Native on Linux | GTK 4, libsoup 3, clang, CMake, Ninja. Without a system Ninja: `uv venv ~/.cache/native-eval/rn-gtk/venv && VIRTUAL_ENV=~/.cache/native-eval/rn-gtk/venv uv pip install ninja` |
| Exact | GTK 4, a C compiler, rsync and [Bun](https://bun.sh) 1.4.5+, then `harness/setup-exact.sh`; web also needs `rustup target add wasm32-unknown-unknown` |
| Rune on web | `rustup target add wasm32-unknown-unknown`; a clone of [anomalyco/rune](https://github.com/anomalyco/rune) at `fe9b5cfd` in `~/.cache/native-eval/rune`; `cargo install wasm-bindgen-cli --version 0.2.131 --root ~/.cache/native-eval/wbg` |

For Blood, run `harness/setup-blood.sh`. It puts Blood 0.0.22, its source, `wgpu-native` v29 and
two tool wrappers in the cache directory. It needs Clang 19+, a Rust toolchain from rustup (for
the Wasm linker), and on Linux a Vulkan driver and the development packages for Wayland, XCB,
xkbcommon, FreeType, HarfBuzz and Fontconfig.

The first React Native Linux build compiles React Native's C++ core and Hermes into
`~/.cache/react-native-gtk4`.
