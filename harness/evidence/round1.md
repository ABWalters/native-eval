# Results

Eval date: 2026-12-22  Worker model: Claude Haiku 5.5  Scorer: Claude Sonnet 5.5 (independent;
reran every test, mutated each arm, read all frames, did not rely on worker self-reports)

Same spec (`spec/SPEC.md`), same loop (3 rounds), one worker per arm, fresh session each. Frames
and compare JSON are committed under `arms/<arm>/app/out/` (force-added; `out/` is gitignored).

## Summary

| | A: Expo RN (web + Playwright) | B: Exact (web + Playwright + hostless tests) | C: Rune (headless) |
| --- | --- | --- | --- |
| Visual fidelity (1 to 5, designer) | **3.5** | **2.8** | **4.0** |
| Interaction checklist (0 to 7) | 7 | 7 (Copied 2 s revert untested) | 7 |
| Test quality (0 to 4) | 4 | 3 (no `fn` unit test, no-notes case unchecked) | 4 |
| Tests I reran | 8 Playwright + 2 vitest pass; `tsc` clean | 5 hostless + 3 browser pass | 11 `cargo test` pass |
| Mutation (break range rule) | 2 of 7 UI tests fail | 2 of 5 hostless and 1 browser test fail | 2 of 11 fail |
| SSIM mean of 6 (trend only) | 0.52 | 0.51 | 0.53 |
| Rounds used | 3 | 3 | 3 |
| Wall time (session clock, min) | 8.3 | 8.1 | 13.3 |
| Tool calls (failed) | 48 (0) | 58 (0) | 108 (1) |
| Environment or tool failures (own log) | 2 + 2 own bugs | 9 compiler or runner errors | 2 + 3 doc gaps |
| Times human help needed | 0 | 0 | 0 |
| Rule violations | none seen | none seen | none seen |
| Cost (from session data) | $0.36, 40k output tokens | $0.64, 44k | $1.53, 57k |
| Source lines (excl. tests) | about 1,430 TS/TSX | about 485 Contract + Forma | about 1,740 Rust |
| Test lines | 118 e2e + 21 unit | 55 hostless + 27 e2e | 169 |
| Docs it had to learn | none (known stack; 3 `webfetch` of Expo docs) | all of it (about 10 min reading) | all of it (12 doc reads) |
| Path to a real iPhone | Expo Go or EAS build, same code | Mac or remote host; no iOS proof | Mac CI build, then signing |

Ranked recommendation: **A, then C, then B.** See "Conclusion for the real target" below.

## Arm A: Expo RN

### Visual (designer score 1 to 5 per band)

| Frame | Top + title | Card header | Diff body | Pill | Mean | SSIM | MAD |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 01-idle | 3 | 4 | 4 | 3 | 3.5 | 0.517 | 0.092 |
| 02-selected | 3 | 4 | 4 | 3 | 3.5 | 0.515 | 0.088 |
| 03-range-selected | 3 | 4 | 4 | 3 | 3.5 | 0.515 | 0.089 |
| 04-composer-open | n/a | n/a | 4 | 3 | 3.5 | 0.530 | 0.077 |
| 05-note-added | n/a | n/a | 4 | 3 | 3.5 | 0.475 | 0.090 |
| 06-collapsed | 3 | 4 | 3 | 3 | 3.25 | 0.578 | 0.080 |

Visual (1 to 5): **3.5**.

- Top + title (3): title is larger than the reference and wraps to 3 lines, so the page sits
  about 35 px low;
  the tab pill, icons and the two-row outline buttons are right.
- Card header (4): chevron, file icon, name, folder, counts, note badge and Viewed are all there,
  only shifted down by the title.
- Diff body (4): colours, numbers, syntax colours, wrap and the "Change L6" note card with Edit
  match well; Inter loaded, so glyph widths are closest of the three.
- Pill (3): capsule, segments and states are right, but the Expo dev-tools button covers its left
  end (hides the `×` and "Files"). That is a dev overlay, not app code; I scored the capture as is.
- Gutter: 20 px as the spec says (reference looks like 12). Title wrap: 3 lines vs 2.
- Safe area: none (no `react-native-safe-area-context`), so the top row sits under the status bar on
  a real iPhone. Icons: lucide, close to the reference. Fonts: Inter via `expo-font`.

### Interaction checklist (tick)

1 [x]  2 [x]  3 [x]  4 [x]  5 [x]  6 [x]  7 [x]   = 7 / 7

I reran `arms/a-expo-rn/loop.sh start` then `test` (8 Playwright tests, 6.9 s), `npx vitest run`
(2 tests, both fixtures) and `npx tsc --noEmit`. Mutation: setting the range anchor to the tapped
row in `src/selection.ts` made tests 2 and 3 fail; restored and clean.

### Test quality: 4 / 4  (headless command: `arms/a-expo-rn/loop.sh test`, needs the dev server)

### Loop metrics and friction

- 8.3 min, 48 tool calls, 0 failed, 0 human help. Two real tool surprises: vitest globbed the
  Playwright `.spec.mjs` files; `accessibilityState` did not set `aria-selected` on web.
- Own bugs (2, caught by its own tests): first card diff missing; seeded note on the wrong row.
- Best channel: **Playwright taps plus screenshots**, then the side-by-side image. SSIM stayed flat
  (0.51 to 0.52) across rounds, so the agent could not steer by it. It never used an element tree.
- Time sink: title wrap and gutter (the spec and images disagree); font API guessed wrong once.
- iPhone: untested. Shadow native branch, keyboard push-up, safe area and font metrics are all open
  items. Expo Router in the copied `AGENTS.md` conflicted with TASK.md; it followed TASK.md.

## Arm B: Exact

### Visual (designer score 1 to 5 per band)

| Frame | Top + title | Card header | Diff body | Pill | Mean | SSIM | MAD |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 01-idle | 2 | 3 | 3 | 3 | 2.75 | 0.496 | 0.093 |
| 02-selected | 2 | 3 | 3 | 3 | 2.75 | 0.492 | 0.093 |
| 03-range-selected | 2 | 3 | 3 | 3 | 2.75 | 0.490 | 0.093 |
| 04-composer-open | n/a | n/a | 3 | 3 | 3.0 | 0.500 | 0.085 |
| 05-note-added | n/a | n/a | 3 | 3 | 3.0 | 0.499 | 0.087 |
| 06-collapsed | 2 | 3 | 3 | 3 | 2.75 | 0.588 | 0.073 |

Visual (1 to 5): **2.8**.

- Top + title (2): header has a grey tint and sits shorter; title was cut to 28 px; the three outline
  buttons are on one row and have no icons (reference: two rows with chevrons and a check).
- Card header (3): the badge is a pencil glyph in a black dot instead of the comment icon with a
  count; rest is present.
- Diff body (3): colours and numbers fine, but font fell back to Liberation Sans and Noto Mono
  (Inter and JetBrains Mono not installed), rows are taller, and the note is plain text with no card.
- Pill (3): wide white capsule with `Files 0/3`, text-only Copy and no icon, glyph arrows; the
  selected state shows `×` and `7` correctly.
- Gutter: 20. Safe area: none in the code (web only). Icons: `symbol:` roles, no chevron or arrows.

### Interaction checklist (tick)

1 [x]  2 [x]  3 [x]  4 [x]  5 [x]  6 [x]  7 [x]   = 7 / 7

Item 5: hostless test checks the three-note copy text and the `Copied` label; the 2 s revert is
built (a `task`) but untested. I reran `exact check web` (pass), `exact test` (5 pass) and the 3
browser tests (pass). Mutation: adding `anchor = i` to the range branch failed 2 hostless and 1
browser test; restored.

### Test quality: 3 / 4  (headless command: `exact test`, about 0.1 s)

Point 3 missed: Contract has no way to unit-test a `fn`, so `buildFeedback` is only checked via the
UI for the three-note case; the no-notes case is not checked. One test line is 783 characters.

### Loop metrics and friction

- 8.1 min, 58 tool calls, 0 failed, 0 human help, about 10 min of that reading docs first.
- 9 compiler or runner errors, each fixed in 1 to 5 min: line-continuation rules, root component
  order, `press` only on `button`, `web.static-required` (dynamic colours refused on web), and a
  hostless `verify` failure naming the wrong construct (`rotate`). Docs and checker disagree on
  `press` and on the `recipes/` syntax.
- Best channel: **the compiler's explanations and `exact test`** (about 100 ms, caught a real
  mutation). Screenshots helped less; the agent said the side-by-side image beat SSIM.
- Missing: no scroll step in the helpers (wrote `shoot.mjs`), no `fn` unit tests, no
  code-highlight story, no font bundling note.
- iPhone: only `exact check web` ran. `exact check ios` was not run, `host.ios` is a placeholder,
  fonts need bundling.

## Arm C: Rune

### Visual (designer score 1 to 5 per band)

| Frame | Top + title | Card header | Diff body | Pill | Mean | SSIM | MAD |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 01-idle | 4 | 4 | 4 | 4 | 4.0 | 0.537 | 0.086 |
| 02-selected | 4 | 4 | 4 | 4 | 4.0 | 0.528 | 0.092 |
| 03-range-selected | 4 | 4 | 4 | 4 | 4.0 | 0.528 | 0.090 |
| 04-composer-open | n/a | n/a | 4 | 4 | 4.0 | 0.500 | 0.083 |
| 05-note-added | n/a | n/a | 4 | 4 | 4.0 | 0.481 | 0.085 |
| 06-collapsed | 4 | 4 | 3 | 4 | 3.75 | 0.609 | 0.070 |

Visual (1 to 5): **4.0**.

- Top + title (4): back, tab pill, settings are close; title is 2 lines at the right size; buttons
  wrap to two rows with chevrons (the third uses a chevron, not a check). A sun-like settings icon
  differs from the gear.
- Card header (4): chevron, name, folder, counts, note badge, divider and Viewed match.
- Diff body (4): tinted rows, syntax colours, wrap and the "Change L6" note card all match; platform
  mono font is a little wide. Frame 06 collapsed cards use placeholders, per spec (3).
- Pill (4): floating capsule with `×`, `7`, Change | Ask, `+ Note`, and Copy with icon; narrower
  than reference. No dev overlay.
- Gutter: 20. Safe area: none in the app (the framework supplies insets, not checked). Icons: 19
  hand-drawn SVGs, not checked against a set. Fonts: platform fonts, Inter not bundled.

### Interaction checklist (tick)

1 [x]  2 [x]  3 [x]  4 [x]  5 [x]  6 [x]  7 [x]   = 7 / 7

I reran `cargo test` (11 pass, including `copy_cases_match` and an upward-range test). Mutation:
changing the range anchor in `src/state.rs` failed 2 tests; restored and green (11 pass).

### Test quality: 4 / 4  (headless command: `cargo test`, or `arms/c-rune/loop.sh test`)

### Loop metrics and friction

- 13.3 min, 108 tool calls (1 failed read), 0 human help. Slowest and costliest arm, but the only one
  that learned a framework it had never seen and still produced the closest frames.
- Own mistakes: built the template instead of `app/` for about 4 min (`APP` default); `shot`
  printed `saved` after a failed script (6 min); `el()` is a row so scroll never worked (10 min);
  absolute-position frame (5 min); scroll script form and sign (4 min); no bundled icons (8 min).
- Best channel: **`--tree` and in-process `Runtime` tests** (tap, wheel, clipboard, clock) for
  behaviour; the **side-by-side image** for looks. The `--snap` frame replaced a browser entirely.
- Missing: icon set location, default fonts per platform, scroll example, the coordinate frame of
  `absolute`.
- iPhone: never built for iOS. `Runtime::take_copy_request` was tested, the real clipboard was not.

## Conclusion for the real target

The target is an iPhone Pocket Review: diff list with tap selection, markdown, voice recording, a
sandboxed HTML view, a Keychain token, local notes and a TestFlight path.

**1. A: Expo RN (recommended).** Same code runs on an iPhone, and every target feature has a
supported module: `expo-audio` (voice), `react-native-webview` (sandboxed HTML), `expo-secure-store`
(Keychain), `expo-sqlite` or `expo-file-system` (notes), a markdown library, and EAS Build and
Submit for TestFlight. Real device: install Expo Go for early checks (it cannot run native modules
that are not bundled), then an EAS development build. Both builds and TestFlight need the **$99
Apple Developer account**; Expo Go alone does not. It scored 7 of 7, 4 of 4 tests and the cheapest loop (about as fast as B). Weak points: the title and safe-area work are open, and Haiku already knows this
stack.

**2. C: Rune.** The best-looking result and the best headless loop (no browser at all). But on iOS
it needs a Mac build: WKWebView only through `NativeView`, `Voice` not `Recorder`, and a Mac CI
build (unsigned IPA built on a hosted Mac runner;
TestFlight still needs the $99 account and signing). Nothing has been run on a device, the framework
is pinned to one revision, and icons, fonts and keyboard behaviour are all DIY. Choose it only if a
Rust UI is a goal in itself.

**3. B: Exact.** Strongest compiler feedback and the smallest source, but the lowest visual score,
and the target features run into its limits: iOS needs a Mac or a remote host (no iOS check was
run), `@exact/webview` refuses all hosts (no sandboxed HTML view), `@exact/media` records audio on
web and on standalone iOS apps without collections only, there is no `fn` unit-test form and web
refuses dynamic colour values. v0.1.0, no device proof. Revisit after it has an iOS story.

Single main reason for A: it is the only arm whose output code is already a shipped-iPhone stack,
with a documented TestFlight path and a library for every required feature.

## Fairness notes and weaknesses of this eval

- One run per arm, one Haiku model. Differences of one step on a band are inside the noise.
- A and B were only seen on the web; C only headless. None ran on an iPhone, so safe area,
  keyboard, shadows, fonts and touch behaviour are unverified for all three.
- The reference came from a web app, so a web-rendered arm (A) is favoured on fonts, wrap and
  shadow. Even so, C beat A on layout, which suggests the gap is real.
- A needed no new learning; B and C had to read docs. A's lower time and cost partly reflect prior
  training exposure; C's higher cost reflects learning Rune from scratch.
- B's fonts fell back because Inter and JetBrains Mono were not installed on the box, which
  penalises its diff band; A loaded Inter from a package.
- Frame 06 in the reference shows two notes (state carried over); B and C show one. The spec
  only says the first card is Viewed, so I did not penalise it.
- SSIM was flat (0.48 to 0.61) and did not separate the arms; the designer scores did.
- Workers had prior docs exposure (the Exact docs and Rune docs were pre-fetched locally), and
  `loop.sh` shaped each loop. Times are from session timestamps; the `session` clock includes
  model latency.
- Cost and token counts come from OpenCode session data and may be approximate.
