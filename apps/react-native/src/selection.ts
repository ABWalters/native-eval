// Line selection rules from SPEC.md section 3. Pure: works on display-row indexes.
import type { DiffRow, Side } from './diff';

export type Selection = { path: string; anchor: number; focus: number };

// Tapping a line number. Returns the new selection (null = cleared).
export function tapLine(sel: Selection | null, path: string, index: number): Selection | null {
  if (!sel || sel.path !== path) return { path, anchor: index, focus: index };
  const lo = Math.min(sel.anchor, sel.focus);
  const hi = Math.max(sel.anchor, sel.focus);
  if (index >= lo && index <= hi) return null;
  return { path, anchor: sel.anchor, focus: index };
}

export function rangeOf(sel: Selection): [number, number] {
  return [Math.min(sel.anchor, sel.focus), Math.max(sel.anchor, sel.focus)];
}

// The span a note records. Side comes from the last tapped row; numbers are the
// first and last row numbers on that side inside the selection.
export function spanOf(rows: DiffRow[], sel: Selection) {
  const [lo, hi] = rangeOf(sel);
  const side: Side = rows[sel.focus].side;
  const inRange = rows.slice(lo, hi + 1);
  const numbers = inRange.filter((r) => r.side === side).map((r) => r.number);
  return {
    side,
    start: Math.min(...numbers),
    end: Math.max(...numbers),
    quoted: inRange.map((r) => r.code).join('\n'),
    after: hi,
  };
}

// Label in the pill: "7" for one row, "7–8" for a range (en dash).
export function selectionLabel(rows: DiffRow[], sel: Selection): string {
  const { start, end } = spanOf(rows, sel);
  return start === end ? `${start}` : `${start}–${end}`;
}
