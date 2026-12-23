import { defineConfig } from 'vitest/config';

// Only the pure unit tests. The *.spec.mjs files in e2e/ belong to Playwright.
export default defineConfig({ test: { include: ['src/**/*.test.ts'] } });
