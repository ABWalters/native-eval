#!/usr/bin/env node
// Usage: node harness/blood-web-check.mjs <url>
// A short real-browser pass over the Wasm build. Blood draws on a canvas and its buttons carry no
// names, so this taps by position and reads back what Copy put on the clipboard.
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { chromium } from 'playwright';

const url = process.argv[2];
const root = `${homedir()}/.cache/ms-playwright`;
const executablePath = process.env.CHROMIUM_PATH ?? readdirSync(root)
  .filter((d) => d.startsWith('chromium_headless_shell-')).sort().reverse()
  .map((d) => `${root}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`)
  .find((p) => existsSync(p));
const browser = await chromium.launch({ executablePath });
let failed = 0;
async function check(name, path, run) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true,
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // The host draws its text with fillText: record it, as the page has no text to query.
  await page.addInitScript(() => {
    const draw = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function fillText(text, ...rest) {
      (globalThis.drawn ??= new Set()).add(text);
      return draw.call(this, text, ...rest);
    };
  });
  const seen = () => page.evaluate(() => [...(globalThis.drawn ?? [])].join('|'));
  const tap = async (x, y) => { await page.touchscreen.tap(x, y); await page.waitForTimeout(700); };
  try {
    await page.goto(new URL(path, url).href, { waitUntil: 'load' });
    await page.waitForTimeout(2000);
    await run({ page, seen, tap });
    if (errors.length) throw new Error(errors[0]);
    console.log(`PASS  ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`FAIL  ${name}: ${error.message.split('\n')[0]}`);
  }
  await context.close();
}
const expect = (ok, message) => { if (!ok) throw new Error(message); };

await check('inbox, open #12, Copy reaches the clipboard', '/', async ({ page, seen, tap }) => {
  expect((await seen()).includes('6 to read.'), 'no inbox');
  await tap(190, 180);
  expect((await seen()).includes('Files 0/3'), 'the diff did not open');
  await tap(312, 802);
  const clipboard = await page.evaluate(() => navigator.clipboard.readText());
  expect(clipboard.startsWith('Review of acme/widgets#12:'), `clipboard: ${clipboard.slice(0, 60)}`);
  expect(clipboard === await page.getByTestId('copied-text').textContent(), 'mirror differs');
  await page.evaluate(() => navigator.clipboard.writeText('other'));
  await tap(312, 802);
  const again = await page.evaluate(() => navigator.clipboard.readText());
  expect(again === clipboard, 'a second Copy did not write the clipboard');
});
await check('empty inbox', '/?inbox=empty', async ({ seen }) => {
  expect((await seen()).includes('No open pull requests.'), 'no empty line');
});
await browser.close();
process.exit(failed ? 1 : 0);
