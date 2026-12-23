// Shared Playwright config for the web stacks; justfile `test` runs it from the app folder.
import { defineConfig } from '@playwright/test';
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
const root = `${homedir()}/.cache/ms-playwright`;
const executablePath = process.env.CHROMIUM_PATH ||
  readdirSync(root).filter((d) => d.startsWith('chromium_headless_shell-')).sort().reverse()
    .map((d) => `${root}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`).find((p) => existsSync(p));
export default defineConfig({
  testDir: process.cwd(),
  testMatch: '**/*.spec.mjs',
  use: {
    baseURL: process.env.BASE_URL,
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true,
    launchOptions: { executablePath },
  },
  reporter: 'list',
});
