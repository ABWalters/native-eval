// The seven interaction checks from spec/SPEC.md section 8, driven through the UI.
import { test, expect } from '../../../harness/pw.mjs';

test.beforeEach(async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await page.getByTestId('pr-row-12').tap();
  await expect(page.getByTestId('ln-additions-6')).toBeVisible();
});

test('1. tap a line number selects it and shows the selected pill', async ({ page }) => {
  await page.getByTestId('ln-additions-7').tap();
  await expect(page.getByTestId('pill-clear')).toBeVisible();
  await expect(page.getByTestId('selection-label')).toHaveText('7');
  await expect(page.getByTestId('pill-kind-change')).toBeVisible();
  await expect(page.getByTestId('pill-kind-ask')).toBeVisible();
  await expect(page.getByTestId('pill-note')).toBeVisible();
});

test('2. a second tap extends the range; a tap inside it clears', async ({ page }) => {
  await page.getByTestId('ln-additions-7').tap();
  await page.getByTestId('ln-additions-8').tap();
  await expect(page.getByTestId('selection-label')).toHaveText('7–8');
  await page.getByTestId('ln-additions-7').tap();
  await expect(page.getByTestId('pill-clear')).toHaveCount(0);
  await expect(page.getByTestId('pill-copy')).toBeVisible();
});

test('3. + Note opens the composer with the toggle and a field', async ({ page }) => {
  await page.getByTestId('ln-additions-7').tap();
  await page.getByTestId('ln-additions-8').tap();
  await page.getByTestId('pill-note').tap();
  await expect(page.getByTestId('composer')).toContainText('NOTE ON LINES 7–8');
  await expect(page.getByTestId('composer-kind-change')).toBeVisible();
  await expect(page.getByTestId('composer-kind-ask')).toBeVisible();
  await expect(page.getByTestId('composer-input')).toBeVisible();
});

test('4. Add saves a note under the line and bumps the pill count', async ({ page }) => {
  await expect(page.getByTestId('pill-notes-count')).toHaveText('1');
  await page.getByTestId('ln-additions-7').tap();
  await page.getByTestId('pill-note').tap();
  await expect(page.getByTestId('composer-add')).toBeDisabled();
  await page.getByTestId('composer-kind-ask').tap();
  await page.getByTestId('composer-input').fill('Why 60 seconds?');
  await page.getByTestId('composer-add').tap();
  await expect(page.getByTestId('note-1')).toContainText('Ask');
  await expect(page.getByTestId('note-1')).toContainText('L7');
  await expect(page.getByTestId('note-1')).toContainText('Why 60 seconds?');
  await expect(page.getByTestId('pill-notes-count')).toHaveText('2');
});

test('5. Copy shows Copied for about 2 s and copied-text holds the feedback', async ({ page }) => {
  await page.getByTestId('pill-copy').tap();
  await expect(page.getByTestId('pill-copy')).toContainText('Copied');
  const text = await page.getByTestId('copied-text').textContent();
  expect(text.startsWith('Review of acme/widgets#12: Retry webhook deliveries')).toBe(true);
  expect(text).toContain('1. [Change] src/retry.ts:L6 @1a2b3c4');
  expect(text).toContain('>   const jitter = Math.random() * 250;');
  await expect(page.getByTestId('pill-copy')).toContainText('Copy', { timeout: 4000 });
});

test('6. Viewed collapses the first card and expands it again', async ({ page }) => {
  await expect(page.getByTestId('ln-additions-7')).toBeVisible();
  await page.getByTestId('file-0-viewed').tap();
  await expect(page.getByTestId('ln-additions-7')).toHaveCount(0);
  await expect(page.getByTestId('pill-files')).toHaveText('Files 1/3');
  await page.getByTestId('file-0-viewed').tap();
  await expect(page.getByTestId('ln-additions-7')).toBeVisible();
});

test('7. tapping a tab changes the active tab', async ({ page }) => {
  await page.getByTestId('tab-notes').tap();
  await expect(page.getByTestId('tab-notes')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('tab-changes')).not.toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('ln-additions-7')).toHaveCount(0);
  await page.getByTestId('tab-changes').tap();
  await expect(page.getByTestId('ln-additions-7')).toBeVisible();
});
