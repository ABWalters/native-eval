// Capture the nine reference states by real taps and compare them with spec/reference/.
//   node harness/frames.mjs <react-native|exact|rune> [outDir]
// outDir defaults to apps/<stack>/out.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { driver } from './drive.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const [stack, outArg] = process.argv.slice(2);
const out = resolve(outArg ?? join(ROOT, 'apps', stack, 'out'));
mkdirSync(out, { recursive: true });

const select = ['ln-additions-7'];
const range = [...select, 'ln-additions-8'];
const composer = [...range, 'pill-note'];
const DIFF = {
  '01-idle': { taps: [] },
  '02-selected': { taps: select },
  '03-range-selected': { taps: range },
  '04-composer-open': { taps: composer, scroll: 230 },
  '05-note-added': { taps: composer, note: 'Name the 60 second limit.', scroll: 230 },
  '06-collapsed': { taps: ['file-0-viewed'] },
};

const d = await driver(stack);
const failed = [];
async function capture(name, script) {
  try {
    await script();
    await d.shot(join(out, `${name}.png`));
  } catch (error) {
    failed.push(`${name}: ${error.message.split('\n')[0]}`);
  }
}

await capture('inbox-populated', () => d.open());
await capture('inbox-scrolled', async () => { await d.open(); await d.scroll(4000); });
await capture('inbox-empty', () => d.open({ empty: true }));
for (const [name, frame] of Object.entries(DIFF)) {
  await capture(name, async () => {
    await d.open();
    if (await d.has('pr-row-12')) await d.tap('pr-row-12');
    for (const id of frame.taps) await d.tap(id);
    if (frame.note) {
      await d.type('composer-input', frame.note);
      await d.tap('composer-add');
    }
    if (frame.scroll) {
      await d.scroll(-4000);
      await d.scroll(frame.scroll);
    }
  });
}
await d.close();

const scores = {};
for (const name of ['inbox-populated', 'inbox-scrolled', 'inbox-empty', ...Object.keys(DIFF)]) {
  const inbox = name.startsWith('inbox');
  const ref = join(ROOT, 'spec', 'reference', ...(inbox ? ['inbox'] : []), `${name}.png`);
  const shot = join(out, `${name}.png`);
  if (failed.some((f) => f.startsWith(`${name}:`)) || !existsSync(ref)) continue;
  const bands = inbox ? 'header:0-150,rows:150-844' : 'top:0-315,body:315-775,pill:775-844';
  const json = execFileSync(join(ROOT, 'harness', 'compare'),
    [shot, ref, '--out', join(out, 'cmp'), '--name', name, '--bands', bands],
    { encoding: 'utf8' });
  scores[name] = JSON.parse(json);
  const { ssim, mad } = scores[name].overall;
  console.log(`${name}: ssim ${ssim} mad ${mad}`);
}
writeFileSync(join(out, 'compare.json'), JSON.stringify(scores, null, 2));
console.log(`side-by-side images: ${join(out, 'cmp')}`);
for (const f of failed) console.log(`MISSING ${f}`);
process.exit(failed.length ? 1 : 0);
