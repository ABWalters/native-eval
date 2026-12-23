#!/usr/bin/env node
// Usage: node harness/shot-web.mjs <url> <outPrefix>
// Saves <outPrefix>-inbox.png, taps PR #12 and saves <outPrefix>-diff.png, at 390x844.
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { chromium } from 'playwright';

const [url, prefix] = process.argv.slice(2);
const root = `${homedir()}/.cache/ms-playwright`;
const executablePath = process.env.CHROMIUM_PATH ?? readdirSync(root)
  .filter((d) => d.startsWith('chromium_headless_shell-')).sort().reverse()
  .map((d) => `${root}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`)
  .find((p) => existsSync(p));
const browser = await chromium.launch({ executablePath });
const page = await browser.newPage({
  viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true,
});
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(url, { waitUntil: 'load' });
// Rune draws on a canvas, so it has no test IDs: wait longer, then tap the first row by position.
const row = page.getByTestId('pr-row-12');
const canvas = page.locator('canvas');
await row.or(canvas).first().waitFor();
await page.waitForTimeout(2500);
await page.screenshot({ path: `${prefix}-inbox.png` });
if (await row.count()) await row.tap();
else await page.touchscreen.tap(190, 180);
await page.waitForTimeout(1500);
await page.screenshot({ path: `${prefix}-diff.png` });
await browser.close();
for (const e of errors) console.error(`[pageerror] ${e}`);
console.log(`saved ${prefix}-inbox.png and ${prefix}-diff.png`);
process.exit(errors.length ? 1 : 0);
