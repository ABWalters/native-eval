// One driver interface over the three stacks, used by frames.mjs and checklist.mjs.
//   open({ empty })  start fresh      tap(id)      type(id, text)     scroll(px)  (+ is down)
//   has(id)          shown?           text(id)     text of the element and its children
//   shot(path)       390x844 PNG      close()
// react-native and exact: web, so their dev server must be running. rune and blood: the built
// binary, rendered headless.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const cache = process.env.NATIVE_EVAL_CACHE ?? `${homedir()}/.cache/native-eval`;

const URLS = { 'react-native': 'http://127.0.0.1:8091/', exact: 'http://127.0.0.1:8766/' };

async function webDriver(stack) {
  const { chromium } = await import('playwright');
  const root = `${homedir()}/.cache/ms-playwright`;
  const exe = readdirSync(root).filter((d) => d.startsWith('chromium_headless_shell-')).sort()
    .reverse().map((d) => `${root}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`)
    .find((p) => existsSync(p));
  const browser = await chromium.launch({ executablePath: exe });
  const base = process.env.BASE_URL || URLS[stack];
  let ctx;
  let page;
  const el = (id) => page.getByTestId(id).first();
  const pause = () => page.waitForTimeout(300);
  return {
    async open({ empty = false } = {}) {
      await ctx?.close();
      ctx = await browser.newContext({
        viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true,
        isMobile: true, permissions: ['clipboard-read', 'clipboard-write'],
      });
      page = await ctx.newPage();
      await page.goto(empty ? `${base}?inbox=empty` : base, { waitUntil: 'load' });
      await page.waitForTimeout(1500);
    },
    async tap(id) { await el(id).tap({ timeout: 4000 }); await pause(); },
    async type(id, value) { await el(id).fill(value, { timeout: 4000 }); await pause(); },
    async scroll(px) {
      await page.mouse.move(195, 400);
      await page.mouse.wheel(0, px);
      await pause();
    },
    async has(id) { return (await page.getByTestId(id).count()) > 0 && el(id).isVisible(); },
    async text(id) { return (await el(id).textContent({ timeout: 4000 })) ?? ''; },
    async shot(path) { await page.screenshot({ path }); },
    async close() { await browser.close(); },
  };
}

function runeDriver() {
  const bin = process.env.RUNE_BIN
    ?? `${process.env.CARGO_TARGET_DIR ?? `${cache}/rune-target`}/debug/pocket-review`;
  const tmp = `${cache}/tmp/drive-${process.pid}`;
  mkdirSync(tmp, { recursive: true });
  let steps = [];
  let scene = [];
  let clock = 0.1;
  // The binary is stateless: every query replays the whole script from a fresh start.
  function run(extra, list = steps) {
    writeFileSync(join(tmp, 'script.json'), JSON.stringify(list));
    const args = [...scene, ...(list.length ? ['--script', join(tmp, 'script.json')] : []),
      '--size', '390x844', '--scale', '1', '--theme', 'light', '--settle', ...extra];
    execFileSync(bin, args, { stdio: 'pipe', timeout: 30000 });
  }
  function tree(list = steps) {
    run(['--tree', join(tmp, 'tree.json')], list);
    return JSON.parse(readFileSync(join(tmp, 'tree.json'), 'utf8')).elements;
  }
  const push = (step, seconds = 0.3) => {
    steps.push({ t: Number(clock.toFixed(2)), ...step });
    clock += seconds;
  };
  const find = (id) => tree().find((e) => e.key === id);
  async function scroll(px) {
    push({ type: 'scroll', x: 195, y: 400, dy: -px, dur: 0.2 }, 0.6);
  }
  async function tap(id) {
    let e = find(id);
    if (!e) throw new Error(`no element with key "${id}"`);
    // The floating pill covers y 776-828; the top row covers y 0-52. Scroll clear of both.
    const fixed = /\/pill\b|^#0\/pill|\/(back|settings|tab-)/.test(e.path) || id.startsWith('pill');
    const y = e.rect[1] + e.rect[3] / 2;
    if (!fixed && (y > 750 || y < 60)) await scroll(y - 420);
    push({ type: 'tap', key: id });
    tree();
  }
  return {
    async open({ empty = false } = {}) {
      steps = [];
      clock = 0.1;
      scene = empty ? ['--scene', 'inbox-empty'] : [];
      tree();
    },
    tap,
    async type(id, value) {
      await tap(id);
      push({ type: 'type', text: value, every: 0.02 }, value.length * 0.02 + 0.3);
    },
    scroll,
    async has(id) { return Boolean(find(id)); },
    async text(id) {
      const all = tree();
      const root = all.find((e) => e.key === id);
      if (!root) throw new Error(`no element with key "${id}"`);
      return all.filter((e) => e.path === root.path || e.path.startsWith(`${root.path}/`))
        .map((e) => e.text ?? '').join('');
    },
    async shot(path) { run(['--snap', path]); },
    async close() {},
  };
}

// The Blood binary is stateless too: each query replays the steps on a windowless scene and prints
// "<test ID>\t<text>" lines. Activation is by ID, so no scrolling is needed.
function bloodDriver() {
  const bin = process.env.BLOOD_BIN ?? `${cache}/blood-out/pocket-review`;
  let steps = [];
  let flags = [];
  const tree = (list = steps) => new Map(
    execFileSync(bin, ['--dump', ...flags, ...list], { encoding: 'utf8', timeout: 30000 })
      .split('\n').filter(Boolean).map((line) => line.split('\t')));
  const push = (step) => {
    tree([...steps, step]);
    steps.push(step);
  };
  return {
    async open({ empty = false } = {}) {
      steps = [];
      flags = empty ? ['--empty'] : [];
    },
    async tap(id) { push(`tap:${id}`); },
    async type(id, value) { push(`type:${id}:${value}`); },
    async scroll() {},
    async has(id) { return tree().has(id); },
    async text(id) {
      const found = tree().get(id);
      if (found === undefined) throw new Error(`no element with key "${id}"`);
      return found;
    },
    async close() {},
  };
}

export async function driver(stack) {
  if (stack === 'blood') return bloodDriver();
  return stack === 'rune' ? runeDriver() : webDriver(stack);
}
