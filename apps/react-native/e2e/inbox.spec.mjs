// The eight inbox checks from spec/inbox.md section 7, driven through the UI.
import { test, expect } from '../../../harness/pw.mjs';

const ROW_ORDER = ['pr-row-12', 'pr-row-7', 'pr-row-31', 'pr-row-108', 'pr-row-9', 'pr-row-54'];

test.beforeEach(async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await expect(page.getByTestId('inbox')).toBeVisible();
});

test('1. the app starts on the inbox with six rows in fixture order', async ({ page }) => {
  await expect(page.getByText('6 to read.')).toBeVisible();
  const ids = await page
    .locator('[data-testid^="pr-row-"]')
    .evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')));
  expect(ids).toEqual(ROW_ORDER);
  await expect(page.getByTestId('pr-row-12')).toContainText('acme/widgets · #12');
  await expect(page.getByTestId('pr-row-12')).toContainText('Retry webhook deliveries');
});

test('2. tapping #12 opens its diff', async ({ page }) => {
  await page.getByTestId('pr-row-12').tap();
  await expect(page.getByTestId('ln-additions-6')).toBeVisible();
  await expect(page.getByTestId('inbox')).toHaveCount(0);
});

test('3. back returns to the inbox', async ({ page }) => {
  await page.getByTestId('pr-row-12').tap();
  await page.getByTestId('back').tap();
  await expect(page.getByTestId('inbox')).toBeVisible();
  await expect(page.getByTestId('pr-row-12')).toBeVisible();
});

test('4. #7 shows its own title, its one file and its diff', async ({ page }) => {
  await page.getByTestId('pr-row-7').tap();
  await expect(page.getByText('Bump the CLI parser to a new major version')).toBeVisible();
  await expect(page.getByTestId('file-0-header')).toContainText('package.json');
  await expect(page.getByTestId('file-1-header')).toHaveCount(0);
  await expect(page.getByTestId('ln-additions-5')).toBeVisible();
  await expect(page.getByTestId('ln-additions-7')).toHaveCount(0);
  await expect(page.getByTestId('pill-files')).toHaveText('Files 0/1');
});

test('5. notes and Viewed on #12 survive back and reopen', async ({ page }) => {
  await page.getByTestId('pr-row-12').tap();
  await page.getByTestId('ln-additions-7').tap();
  await page.getByTestId('pill-note').tap();
  await page.getByTestId('composer-input').fill('Keep the cap at 60 s.');
  await page.getByTestId('composer-add').tap();
  await expect(page.getByTestId('pill-notes-count')).toHaveText('2');
  await page.getByTestId('file-0-viewed').tap();
  await expect(page.getByTestId('pill-files')).toHaveText('Files 1/3');

  await page.getByTestId('back').tap();
  await page.getByTestId('pr-row-12').tap();
  await expect(page.getByTestId('pill-notes-count')).toHaveText('2');
  await expect(page.getByTestId('pill-files')).toHaveText('Files 1/3');
  // The card is collapsed by Viewed; the chevron opens it without changing Viewed.
  await page.getByTestId('file-0-collapse-toggle').tap();
  await expect(page.getByText('Keep the cap at 60 s.')).toBeVisible();
  await expect(page.getByTestId('pill-files')).toHaveText('Files 1/3');
});

test("6. #12's notes do not appear in #7", async ({ page }) => {
  await page.getByTestId('pr-row-12').tap();
  await expect(page.getByTestId('pill-notes-count')).toHaveText('1');
  await page.getByTestId('back').tap();
  await page.getByTestId('pr-row-7').tap();
  await expect(page.getByTestId('pill-notes-count')).toHaveText('0');
  await expect(page.getByText('Cap the jitter at maxDelayMs')).toHaveCount(0);
});

test("7. Copy in #7 uses #7's metadata", async ({ page }) => {
  await page.getByTestId('pr-row-7').tap();
  // Copy only appears once the PR has a note (diff-screen rule), so add one on #7 first.
  await page.getByTestId('ln-additions-5').tap();
  await page.getByTestId('pill-note').tap();
  await page.getByTestId('composer-input').fill('Why the major bump?');
  await page.getByTestId('composer-add').tap();
  await page.getByTestId('pill-copy').tap();
  await expect(page.getByTestId('pill-copy')).toContainText('Copied');
  const text = await page.getByTestId('copied-text').textContent();
  expect(text.startsWith(
    'Review of acme/tools#7: Bump the CLI parser to a new major version (head 9f8e7d6)',
  )).toBe(true);
  expect(text).toContain('Branch chore/parser-major → main.');
  expect(text).toContain('1. [Change] package.json:L5 @9f8e7d6');
  expect(text).toContain('Why the major bump?');
  expect(text).not.toContain('acme/widgets');
  expect(text).not.toContain('src/retry.ts');
});

test('8. the empty state shows when the app starts with no PRs', async ({ page }) => {
  await page.goto('/?inbox=empty');
  await expect(page.getByTestId('inbox-empty')).toHaveText('No open pull requests.');
  await expect(page.getByText('0 to read.')).toBeVisible();
  await expect(page.locator('[data-testid^="pr-row-"]')).toHaveCount(0);
});
