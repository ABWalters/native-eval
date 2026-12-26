# React Native screens on a native desktop GUI

Frozen: add no features here. New React desktop work goes in
[experiments/rn-host](../../experiments/rn-host). This app goes once that host has a native virtual
list and matches this one's jump-to-end time.

The [React Native app](../react-native) running on Linux without React Native's own views: its
React code runs in [QuickJS-ng](https://github.com/quickjs-ng/quickjs), a custom
[React reconciler](https://github.com/facebook/react/tree/main/packages/react-reconciler) turns
each commit into a JSON tree, and a host window draws it. There are two hosts for the same tree.

```sh
harness/setup-blood.sh          # Blood host only
just run  react-blood linux     # Blood's `ui` draws the tree
just run  react-rune linux      # Rune draws the tree
just test react-blood linux     # type check, host draw tests, shared checklist
```

Linux x86-64 only, and it needs a Vulkan GPU. It is a proof of concept, not a React Native platform:
there is no layout measurement, animation, native module or developer tooling.

## What is reused

`apps/react-native/App.tsx` and `src/` (about 1,560 lines: screens, components, hooks and logic)
are bundled **unchanged** for both hosts. `shims/` stands in for `react-native` (including `FlatList`),
`expo-clipboard`, `expo-font`, `expo-status-bar`, safe areas and the Lucide icons.

| Part | Lines, about | Shared |
| --- | --- | --- |
| App code from `apps/react-native` | 1,560 | both |
| `renderer/`, `shims/`, `build.mjs` | 700 | both |
| `hosts/blood/` | 1,000, plus 100 of tests | Blood |
| `hosts/rune/` | 550 | Rune |

A screen that uses more of React Native (images, modals, animation, measurement) needs more shim
and host code first.

## Long lists

`FlatList` (`shims/flat-list.tsx`) scrolls in the host, on Blood's `VList` or Rune's
`virtual_rows`. React renders only the rows around what shows, when the host asks for them, so a
scroll does not wait for React: a row that has not arrived is blank space of its height. Row heights
cross the pipe once, so give `getItemLayout`; without it every row is 44 points. `scrollToEnd`,
`scrollToIndex`, `scrollToOffset` and `onEndReached` work. There is no header, footer, separator,
section list, horizontal list or `onScroll`.

A plain `ScrollView` still sends every child in every tree.

## What each host misses

Checked in a real window in headless `sway`, both hosts: inbox, open a PR, wheel scroll, select a
line, type a note, Add, Copy with the clipboard read back.

| | Blood | Rune |
| --- | --- | --- |
| Syntax colouring | yes | yes |
| Icons | Lucide, drawn as lines | **characters**; Copy and file icons are blank |
| Dividers and one-side borders | yes | yes, one colour a box |
| Shadows | yes | **no** |
| Note field | **one line** of text in a tall box | wraps; no caret seen |
| Placeholder | **shows "Note text"**, which the app lacks | none, as the app |
| Heading letter spacing | **no** | yes |
| Wrapping rows of buttons | **no**: labels wrap inside the buttons | yes |
| Emoji | **no**: boxes | yes |
| Accessibility tree on Linux | **no** | yes |

## The checklist

`harness/checklist.mjs` runs here by talking to the React side alone, with no window. It proves
the app logic on QuickJS and the reconciler, **not** what either host draws. Screenshots and the
hand-driven flow above cover drawing.
