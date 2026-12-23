# Friction log: Arm B (Exact / Contract)

Each bullet: what I tried, what went wrong, time cost (minutes, rough), and whether I needed help.
No human help was needed for any step.

## Setup and docs

- Read the docs in the order the TASK lists them (card, learn pages, forma, testing, browser
  interactions, CLI). About 10 minutes. The card and the learn pages were enough to write the
  first version. The `recipes/*.md` files use a colon-less block form (`component Notes` with no
  colon, `view` with no colon). That contradicts the learn pages, so I used the colon form.
- `exact feedback local` worked on the first try. Nothing was sent.
- Docs gap: the card does not say which attribute values are allowed to be dynamic on web. I
  learned that the hard way (see the `web.static-required` bullet below).

## Compiler errors (all fixed; each cost 1 to 3 minutes)

- `syntax-expected-expression`: a line that ends in `=` (a `fn` whose body starts on the next
  line) and a line that ends in `?` or `:` in a ternary chain are not continuation lines. Fix:
  put the body on a block line, or wrap the ternary chain in `( … )`. The docs list `+ - * / && ||
  ?? == != <= >=` as continuations. `?` and `:` are not in that list, so I wanted the docs to say so.
- `analyze-root-props`: the root component must be the first component in the file. I had put a
  helper component first. The message is clear, so it was a 1 minute fix.
- `lower-control-image-unnamed`, `web.input-invalid`: an image with no `alt` (fix: `alt=""`), and
  a button that shows only an image (fix: `aria-label`). The fix text is good. I had to add `alt`
  to 10 images, so a regex helped.
- `lower-press-not-control`: `press=` on a `row` or `view` is refused. Use a `button`. The docs
  list `press` as an event on `view` and `row`, so the docs and the checker disagree. (Browser
  interactions doc says `press` makes a control; the card says `row` takes `press`.)
- `lower-control-unnamed`: a `textarea` needs `aria-label`. Placeholder is not enough. Fix was quick.
- `lower-flex-on-block`: `align-items` on a `view` does nothing. Use `column` or `row`. Good warning.
- `web.static-required`: `color=tok.colour` with a string computed in a `fn` is refused on web
  ("needs finite constant alternatives"). Fix: map a short code (`"kw"`, `"str"`) to colours with a
  literal ternary in the attribute. This cost about 5 minutes. The card mentions literal arms for
  `class=`, but not for colour attributes, and the message does not say that a ternary of literals
  is accepted.
- `lower-row-own-list`: a derive inside each row of `rows` that calls `lineAt(rows, …)`. Fix: move
  the lookup to one derive in the parent (`selStartNum`). The warning says this exactly. Good.
- `lower-termination-bound` (warning, kept): the `feedback` derive walks the notes list. I capped
  it with `slice(0, 20)` and `min(…, 20)`, but the warning stays. I accepted it.
- `lower-text-px-width` (warning, kept): an absolute `width` in px on a hidden copy holder.

## Hostless verify and tests

- `verify.false … implement missing format-7 constructs: value.style.rotate`: `transform=` with
  `rotate(90deg)` makes every hostless test fail, even tests that never touch the element. I
  replaced the rotated chevron with a text glyph (`⌄` / `›`). Cost about 4 minutes to find. The
  error names the wrong construct, so the cause was hard to see. Docs should say which CSS
  properties the hostless runner cannot model.
- Test steps cannot continue a string over lines. The `copied-text` expected value is one 783
  character line in `app.test.contract`. This breaks the 100-column rule. I could not find a
  multi-line form, and a `+` continuation is refused in a test step ("expected end of line").
- There is no unit test for a pure `fn` in Contract (no `test` form calls a `fn`). So `buildFeedback`
  is checked through the UI: I add the three notes of `copy-cases.json`, tap Copy, and compare the
  `copied-text` element with `feedback.expected.md`. The no-notes case is not checked.
- Mutation check: I changed the range rule (`else: head = anchor`). Two hostless tests failed.
  Restored; all five pass.

## Browser checks and screenshots

- `loop.sh shot` works with its default `web-shot.mjs`. It has no scroll step, so frames 04 and 05
  (scrolled about 230 px) need a helper. I wrote `app/shoot.mjs` (same Playwright launch as
  `web-shot.mjs`, plus `scroll` and `type` steps). It lives in my app dir; harness is unchanged.
- `frames.sh <round>` in `app/` runs all six states with real taps and runs `harness/compare`.
  About 20 seconds per round.
- The SSIM numbers moved only a little between rounds (0.49 to 0.59). The side-by-side
  images were more useful for decisions. Native-looking text wraps differently from the reference,
  so SSIM is mostly a noise signal here.
- Fonts: Inter and JetBrains Mono are not installed on this box. The token falls back to Liberation
  Sans, and the mono token to Noto Sans Mono. The title wraps to 3 lines at 31 px, so I set 28 px.
  A real font would change this, and the spec's 31 px may assume Inter's width.
- Symbols: `symbol:` roles worked for back, settings, layers, document, package, pencil, info,
  filter, checkmark, and the Viewed box. No chevron or up/down roles exist, so I used glyphs.

## Friction from the design side

- Forma: tokens with `scheme=fixed` removed all `lower-colour-one-scheme` warnings. Using
  `background-color="surface.header"` by name worked on web.
- The syntax colour tokens are not a Forma concern. I did the highlighting with a per-word `fn`
  and a `Token` child component. It works, but each word is its own element. For a 25-line diff
  that is fine. For a real diff it will be heavy, and the docs have nothing on code highlighting.
- `exact fmt` does not wrap long lines. I wrapped by hand to keep 100 columns. The code is
  correct, but the rule is hard to hold for a long element header. Contract allows a multi-line
  attribute list only inside parentheses, so I used that form.

## Web vs device

- Only the web build was checked. Nothing here was run on iOS or Android. The `symbol:` roles
  were not checked on a device. The `font-family` tokens would need a bundled font on a device.
- `exact check ios` was not run. The app's `app.json` has `host.ios` only as a placeholder.
- The clipboard step (`copyText`) works in the compiler. In the headless browser I did not check
  the real clipboard. The `Copied` label and its 2 second revert (`task revert when copied`) are
  built but not tested.

## Summary

- Rounds used: 3 (round 1 build, round 2 and round 3 fixes from the compare and my own eyes).
- Tool and environment failures: 9 compiler or runner errors that took time (syntax continuations,
  root component order, image alt, press on row, static colour, rotate in hostless verify, and two
  test-only limits). No crashes, no hangs, no permission problems.
- Human help needed: 0.
- Easy: the layout and the state model. `state`, `derive`, `action`, `for … key=`, and a child
  `component` with typed props covered the whole screen. The compiler messages gave the exact fix
  in most cases. Hostless tests (`exact test`) ran in about 100 ms and caught a real mutation.
- Hard: the web-only limits on dynamic attributes, the 100 column rule against Contract's
  line rules, and tests that cannot continue a long string. Also no unit tests for `fn`.
