# Design tokens (excerpt)

Copied from Pocket Review's design doc. Light theme only. Where this file and the reference
images disagree on a small detail, follow the images.

## Tokens

### Colour

The values are in [`tokens.json`](tokens.json), which every app reads. Uses: `bg` page and code
area; `fg` text; `fg2` secondary text and icons; `muted` eyebrows and inactive tabs; `faint` line
numbers and chevrons; `line` borders; `line2` row dividers; `surface` file header, note and composer
rows; `track` segmented controls; `accent` selection edge and links; `selBg` selected lines;
`addBg`/`delBg` and `addFg`/`delFg` changed lines; `chip*` inbox chips; `btn`/`btnText` primary
button; `syntaxString`, `syntaxComment` (keyword is `accent`, number is `muted`).

### Type

Fonts: Inter (UI and prose), JetBrains Mono (code, paths, eyebrows, counts). Turn ligatures off
in code. The mock uses some half-pixel sizes; build to this scale.

| Step      | Size / line height | Weight, tracking     | Use                                      |
| --------- | ------------------ | -------------------- | ---------------------------------------- |
| display   | 40 / 1.02          | 700, −0.035em        | List hero ("Five to read.")              |
| title     | 31 / 1.08          | 700, −0.03em         | PR title                                 |
| heading   | 24 / 1.2           | 700, −0.025em        | Tab heading ("Hand off to an agent")     |
| subhead   | 19 / 1.3           | 600, −0.01em         | PR title in the list, sheet titles       |
| lede      | 17 / 1.5           | 400                  | PR summary, hero subline                 |
| body      | 15 / 1.4           | 400                  | Note text, composer input, settings rows |
| ui        | 13 / 1.3           | 400–500              | Buttons, tabs, toggles, file names       |
| small     | 12 / 1.3           | 400                  | Folders, hints                           |
| meta      | 11 mono / 1.3      | 400, eyebrow +0.08em uppercase | Eyebrows (`// …`), counts, `+14 −6`, line refs |
| code      | 12.5 mono / 1.55   | 400                  | Diff lines (S/M/L setting: 11.5/12.5/14) |

### Spacing, size, radius, shadow

- Base unit 4 px. Page gutter 20. Gap between file cards 12. Section gap 20.
- Heights: top row 52; bottom pill 52 with 44 px segments; file header 40; list and settings
  rows ≥ 56; primary buttons 44. Every tap target is at least 44 × 44 (the Viewed box is a
  16 px square inside a 32 px target; give it 44 in the build).
- Radii: 4 (checkbox, meta chip), 6 (cards, inputs, buttons), 8 (segmented track), 16
  (sheet top corners). The bottom pill, its segments, chips and switches are full.
- Shadows: bottom pill `0 8px 28px rgb(0 0 0 / 0.12)`; active segment
  `0 1px 2px rgb(0 0 0 / 0.08)`; sheets a large soft shadow. Nothing else has a shadow.

