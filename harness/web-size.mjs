#!/usr/bin/env node
// Usage: node harness/web-size.mjs <built web dir>
// Serves a production web build, loads it in Chromium and prints the gzip -9 size of every file
// the page fetched: the same measure for every stack.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { gzipSync } from 'node:zlib';
import { chromium } from 'playwright';

const dir = process.argv[2];
const types = { '.html': 'text/html', '.js': 'text/javascript', '.wasm': 'application/wasm',
  '.css': 'text/css', '.json': 'application/json', '.ttf': 'font/ttf' };
const fetched = new Set();
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
  let file = join(dir, path);
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!existsSync(file)) { res.writeHead(404).end(); return; }
  fetched.add(file);
  res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const root = `${homedir()}/.cache/ms-playwright`;
const executablePath = process.env.CHROMIUM_PATH ?? readdirSync(root)
  .filter((d) => d.startsWith('chromium_headless_shell-')).sort().reverse()
  .map((d) => `${root}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`)
  .find((p) => existsSync(p));
const browser = await chromium.launch({ executablePath });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: 'load' });
await page.waitForTimeout(5000);
await browser.close();
server.close();

const kb = (files) => Math.round(files.reduce(
  (sum, f) => sum + gzipSync(readFileSync(f), { level: 9 }).length, 0) / 1000);
const all = [...fetched];
const fonts = all.filter((f) => /\.(ttf|otf|woff2?)$/.test(f));
console.log(`${kb(all)} KB gzip in ${all.length} files, of which fonts ${kb(fonts)} KB`);
