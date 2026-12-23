#!/usr/bin/env node
// Writes apps/blood/generated.blood from spec/fixtures and spec/tokens.json. Blood has no way to
// embed a file at build time, so the shared data becomes Blood literals.
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('..', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const inbox = JSON.parse(read('spec/fixtures/inbox.json'));
const cases = JSON.parse(read('spec/fixtures/copy-cases.json')).cases;
const tokens = JSON.parse(read('spec/tokens.json')).color;

// Blood interpolates `$` inside string literals.
const s = (v) => JSON.stringify(v ?? '').replaceAll('$', '\\$');
const list = (items, f) => `[${items.map(f).join(', ')}]`;
const variant = (v) => `.${v[0].toUpperCase()}${v.slice(1)}`;
const note = (n) => `Note { path: ${s(n.path)}, side: ${variant(n.side)}, start: ${n.start}, `
  + `end: ${n.end}, kind: ${variant(n.kind)}, quoted: ${s(n.quoted)}, body: ${s(n.body)} }`;
const file = (f) => `File { path: ${s(f.path)}, additions: ${f.additions}, `
  + `deletions: ${f.deletions}, patch: ${s(f.patch)} }`;
const meta = (p) => `repo: ${s(p.repo)}, number: ${p.number}, title: ${s(p.title)}, `
  + `head_sha: ${s(p.headSha)}, head_ref: ${s(p.headRef)}, base_ref: ${s(p.baseRef)}`;
const pull = (p) => `        Pull {
            ${meta(p)}
            author: ${s(p.author)}, age: ${s(p.age)}, artifacts: ${p.artifacts}
            files: ${list(p.files, file)}
            notes: ${list(p.notes, note)}
            viewed: ${list(p.files, () => 'false')}
            collapsed: ${list(p.files, () => 'false')}
        }`;

const consts = Object.entries(tokens).map(([k, v]) =>
  `pub const ${k.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toUpperCase()}: u32 = 0x${v.slice(1)}`);

const test = (c) => {
  const i = c.input;
  const expected = c.expected ?? read(`spec/fixtures/${c.expected_file}`);
  return `test "copy case ${c.name}" {
    let p = Pull {
        ${meta(i)}
        author: "", age: "", artifacts: 0
        files: ${list(i.fileOrder, (path) => file({ path, additions: 0, deletions: 0 }))}
        notes: ${list(i.notes, note)}
        viewed: []
        collapsed: []
    }
    assert build_feedback(p) == ${s(expected)}
}`;
};

writeFileSync(new URL('apps/blood/generated.blood', root), `// Written by harness/gen-blood.mjs.
namespace pocket

${consts.join('\n')}

pub fn load_pulls() -> Vec<Pull> {
    [
${inbox.pulls.map(pull).join(',\n')}
    ]
}

${cases.map(test).join('\n\n')}
`);
