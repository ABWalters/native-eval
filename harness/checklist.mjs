// The behaviour checklist of spec/inbox.md section 7 plus seven diff-screen regressions, driven
// from outside by test ID. The same checks for every stack.
//   node harness/checklist.mjs <react-native|exact|rune|blood|react-blood|react-rune>
//   (web stacks: dev server running)
import { readFileSync } from 'node:fs';
import { driver } from './drive.mjs';

const fixtures = new URL('../spec/fixtures/inbox.json', import.meta.url);
const inbox = JSON.parse(readFileSync(fixtures, 'utf8')).pulls;
const d = await driver(process.argv[2]);

const flat = (s) => s.replace(/\s+/g, '');
function assert(ok, message) { if (!ok) throw new Error(message); }
const shown = async (id) => assert(await d.has(id), `missing ${id}`);
const gone = async (id) => assert(!(await d.has(id)), `${id} should be gone`);
async function contains(id, ...parts) {
  const text = flat(await d.text(id));
  for (const p of parts) assert(text.includes(flat(p)), `${id} lacks "${p}": ${text.slice(0, 90)}`);
}
async function lacks(id, ...parts) {
  const text = flat(await d.text(id));
  for (const p of parts) assert(!text.includes(flat(p)), `${id} contains "${p}"`);
}
async function start(n) {
  await d.open();
  if (n !== undefined && await d.has(`pr-row-${n}`)) await d.tap(`pr-row-${n}`);
}
async function addNote(line, body) {
  await d.tap(line);
  await d.tap('pill-note');
  await d.type('composer-input', body);
  await d.tap('composer-add');
}

const checks = {
  '1 inbox with six correct rows': async () => {
    await start();
    await shown('inbox');
    await gone('ln-additions-6');
    await contains('inbox', '6 to read.');
    // The eyebrow is uppercase on screen. Web stacks keep the source case in the DOM (CSS
    // text-transform); Rune's tree holds the capitals, so compare without case.
    assert(flat(await d.text('inbox')).toLowerCase().includes('openpullrequests'), 'no eyebrow');
    for (const p of inbox) {
      await contains(`pr-row-${p.number}`, p.repo, `#${p.number}`, p.title, p.author, p.age);
    }
    const all = flat(await d.text('inbox'));
    const at = inbox.map((p) => all.indexOf(flat(p.title)));
    assert(at.every((v, i) => v >= 0 && (i === 0 || v > at[i - 1])), 'rows out of order');
  },
  '2 tap #12 opens its diff': async () => {
    await d.open();
    await shown('inbox');
    await d.tap('pr-row-12');
    await shown('ln-additions-6');
    await shown('file-0-header');
    await contains('file-0-header', 'retry.ts');
    await gone('pr-row-7');
  },
  '3 back returns to the inbox': async () => {
    await start(12);
    await d.tap('back');
    await shown('inbox');
    await shown('pr-row-7');
    await gone('ln-additions-6');
  },
  '4 #7 has its own title, files and diff': async () => {
    await start(7);
    await contains('file-0-header', 'package.json');
    await shown('ln-additions-5');
    await shown('ln-deletions-5');
    await gone('file-1-viewed');
    await contains('pill-files', '0/1');
    await contains('pill-notes-count', '0');
  },
  '5 notes and Viewed on #12 survive back and reopen': async () => {
    await start(12);
    await addNote('ln-additions-7', 'Keep this note.');
    await d.tap('file-1-viewed');
    await d.tap('back');
    await d.tap('pr-row-12');
    await contains('pill-notes-count', '2');
    await contains('note-1', 'Keep this note.');
    await contains('pill-files', '1/3');
  },
  '6 #12 notes do not appear in #7': async () => {
    await start(12);
    await addNote('ln-additions-7', 'Only for twelve.');
    await d.tap('back');
    await d.tap('pr-row-7');
    await contains('pill-notes-count', '0');
    await gone('note-0');
    await contains('pill-files', '0/1');
  },
  '7 Copy in #7 uses #7 metadata': async () => {
    await start(12);
    await d.tap('back');
    await d.tap('pr-row-7');
    await addNote('ln-additions-5', 'Pin the exact version.');
    await d.tap('pill-copy');
    await contains('copied-text',
      'Review of acme/tools#7: Bump the CLI parser to a new major version (head 9f8e7d6)',
      'Branch chore/parser-major → main.', 'package.json:L5 @9f8e7d6', 'Pin the exact version.');
    await lacks('copied-text', 'acme/widgets', 'retry.ts', 'jitter');
  },
  '8 empty state': async () => {
    await d.open({ empty: true });
    await shown('inbox-empty');
    await contains('inbox-empty', 'No open pull requests.');
    await contains('inbox', '0 to read.');
    await gone('pr-row-12');
  },
};

const regressions = {
  'R1 tap selects a line': async () => {
    await d.tap('ln-additions-7');
    await shown('pill-clear');
    await contains('selection-label', '7');
    await shown('pill-note');
  },
  'R2 extend, then tap inside clears': async () => {
    await d.tap('ln-additions-7');
    await d.tap('ln-additions-8');
    await contains('selection-label', '7–8');
    await d.tap('ln-additions-7');
    await gone('pill-clear');
  },
  'R3 composer opens': async () => {
    await d.tap('ln-additions-7');
    await d.tap('pill-note');
    for (const id of ['composer', 'composer-input', 'composer-kind-change', 'composer-kind-ask']) {
      await shown(id);
    }
  },
  'R4 Add saves a note': async () => {
    await addNote('ln-additions-7', 'Name the limit.');
    await contains('note-1', 'Name the limit.', 'L7');
    await contains('pill-notes-count', '2');
  },
  'R5 Copy text for #12': async () => {
    await d.tap('pill-copy');
    await contains('pill-copy', 'Copied');
    await contains('copied-text', 'Review of acme/widgets#12: Retry webhook deliveries',
      '(head 1a2b3c4)', '1. [Change] src/retry.ts:L6 @1a2b3c4',
      '>   const jitter = Math.random() * 250;');
  },
  'R6 Viewed collapses and expands': async () => {
    await d.tap('file-0-viewed');
    await gone('ln-additions-7');
    await contains('pill-files', '1/3');
    await d.tap('file-0-viewed');
    await shown('ln-additions-7');
  },
  'R7 tabs switch': async () => {
    await d.tap('tab-notes');
    await gone('file-0-header');
    await d.tap('tab-changes');
    await shown('file-0-header');
  },
};

async function runAll(set, before) {
  let passed = 0;
  for (const [name, check] of Object.entries(set)) {
    try {
      await before?.();
      await check();
      passed += 1;
      console.log(`PASS  ${name}`);
    } catch (error) {
      console.log(`FAIL  ${name}: ${error.message.split('\n')[0]}`);
    }
  }
  return passed;
}
const c = await runAll(checks);
const r = await runAll(regressions, () => start(12));
await d.close();
console.log(`checklist ${c}/8, regressions ${r}/7`);
process.exit(c === 8 && r === 7 ? 0 : 1);
