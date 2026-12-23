// Turns a one-hunk unified diff into display rows. Pure.
export type RowKind = 'context' | 'add' | 'del';
export type Side = 'additions' | 'deletions';

export type DiffRow = {
  kind: RowKind;
  side: Side; // removed rows use the old side; everything else the new side
  number: number;
  code: string;
};

export function parsePatch(patch: string): DiffRow[] {
  const rows: DiffRow[] = [];
  let oldNo = 0;
  let newNo = 0;
  for (const line of patch.split('\n')) {
    const hunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)/.exec(line);
    if (hunk) {
      oldNo = Number(hunk[1]);
      newNo = Number(hunk[2]);
      continue;
    }
    const mark = line.charAt(0);
    const code = line.slice(1);
    if (mark === '-') {
      rows.push({ kind: 'del', side: 'deletions', number: oldNo, code });
      oldNo += 1;
    } else if (mark === '+') {
      rows.push({ kind: 'add', side: 'additions', number: newNo, code });
      newNo += 1;
    } else if (mark === ' ') {
      rows.push({ kind: 'context', side: 'additions', number: newNo, code });
      oldNo += 1;
      newNo += 1;
    }
  }
  return rows;
}
