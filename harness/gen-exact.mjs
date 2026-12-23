#!/usr/bin/env node
// Contract cannot import files outside its app folder, so this writes the shared spec data into
// apps/exact: generated/*.json, app.forma and the copy-text test. All outputs are gitignored.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const read = (file) => readFileSync(join(root, 'spec', file), 'utf8');
const app = join(root, 'apps', 'exact');
const write = (file, text) => writeFileSync(join(app, file), text);
mkdirSync(join(app, 'generated'), { recursive: true });

// One-hunk unified diff to numbered rows; a removed row carries the old line number.
function rows(patch) {
  const [header, ...lines] = patch.split('\n');
  let [, oldNo, newNo] = /^@@ -(\d+)(?:,\d+)? \+(\d+)/.exec(header).map(Number);
  return lines.map((line, at) => {
    const kind = { '+': 'add', '-': 'del' }[line[0]] ?? 'ctx';
    const side = kind === 'del' ? 'deletions' : 'additions';
    const num = kind === 'del' ? oldNo : newNo;
    if (kind !== 'add') oldNo += 1;
    if (kind !== 'del') newNo += 1;
    return { i: at + 1, side, num, kind, code: line.slice(1) };
  });
}

const notes = [];
const pulls = JSON.parse(read('fixtures/inbox.json')).pulls.map((p) => {
  const diff = p.files.find((f) => f.patch);
  const diffRows = diff ? rows(diff.patch) : [];
  for (const n of p.notes) {
    const last = diffRows.find((r) => r.side === n.side && r.num === n.end);
    notes.push({ ...n, id: notes.length, pr: p.number, endIdx: last?.i ?? 1 });
  }
  return {
    num: p.number, repo: p.repo, title: p.title, author: p.author, age: p.age,
    headSha: p.headSha, headRef: p.headRef, baseRef: p.baseRef, artifacts: p.artifacts,
    diffPath: diff?.path ?? '',
    files: p.files.map((f, k) => {
      const slash = f.path.lastIndexOf('/');
      return {
        k, path: f.path, folder: slash < 0 ? '' : f.path.slice(0, slash),
        name: f.path.slice(slash + 1), add: f.additions, del: f.deletions,
      };
    }),
    rows: diffRows,
  };
});
write('generated/pulls.json', `${JSON.stringify(pulls, null, 1)}\n`);
write('generated/notes.json', `${JSON.stringify(notes, null, 1)}\n`);

const tokens = JSON.parse(read('tokens.json')).color;
const names = {
  'page.bg': 'bg', 'ink.fg': 'fg', 'ink.fg2': 'fg2', 'ink.muted': 'muted',
  'ink.faint': 'faint', 'ink.comment': 'syntaxComment', 'code.str': 'syntaxString',
  'line.card': 'line', 'line.row': 'line2', 'chip.bg': 'chipBg', 'chip.line': 'chipLine',
  'chip.fg': 'chipFg', 'surface.header': 'surface', 'surface.track': 'track',
  'track.bg': 'track', 'accent.blue': 'accent', 'sel.bg': 'selBg', 'add.bg': 'addBg',
  'add.fg': 'addFg', 'del.bg': 'delBg', 'del.fg': 'delFg', 'btn.bg': 'btn', 'btn.fg': 'btnText',
};
write('app.forma', [
  'forma pocket',
  'theme',
  ...Object.entries(names).map(([name, key]) => `  ${name} = ${tokens[key]} scheme=fixed`),
  '  font.ui = "Inter", "Liberation Sans", Arial, sans-serif',
  '  font.mono = "JetBrains Mono", "Noto Sans Mono", "Liberation Mono", monospace',
  '',
].join('\n'));

// The three-note case of copy-cases.json, entered through the UI (Contract has no fn tests).
const expected = read('fixtures/feedback.expected.md');
const { notes: input } = JSON.parse(read('fixtures/copy-cases.json')).cases
  .find((c) => c.name === 'three-notes').input;
const steps = ['  tap "pr-row-12"'];
// The first fixture already holds the line 6 note, so only the other two are typed in.
for (const n of input.filter((n) => n.start !== 6).sort((a, b) => (a.side < b.side ? -1 : 1))) {
  for (const line of new Set([n.start, n.end])) steps.push(`  tap "ln-${n.side}-${line}"`);
  steps.push(`  tap "pill-kind-${n.kind}"`, '  tap "pill-note"',
    `  type "composer-input" ${JSON.stringify(n.body)}`, '  tap "composer-add"');
}
write('copy.test.contract', [
  'test "Copy shows Copied and writes the three-note case of copy-cases.json":',
  ...steps,
  '  expect text "pill-notes-count" == "3"',
  '  tap "pill-copy"',
  '  expect text "pill-copy" == "Copied"',
  `  expect text "copied-text" == ${JSON.stringify(expected)}`,
  '',
].join('\n'));
