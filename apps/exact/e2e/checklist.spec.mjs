import { test, expect } from '../../../harness/pw.mjs';
// Browser checks for SPEC §8 items 1, 2, 3, 4, 6 and 7 (copy text: app.test.contract).
// The app starts on the inbox, so diff tests first tap PR #12.
test.beforeEach(async ({ page }) => { await page.goto('/'); });
const openTwelve = async (page) => { await page.getByTestId('pr-row-12').tap(); };
test('inbox shows six rows, and back returns to it', async ({ page }) => {
  await expect(page.getByTestId('inbox-count')).toHaveText('6 to read.');
  await expect(page.getByTestId('pr-row-7')).toBeVisible();
  await openTwelve(page);
  await expect(page.getByTestId('ln-additions-7')).toBeVisible();
  await page.getByTestId('back').tap();
  await expect(page.getByTestId('pr-row-12')).toBeVisible();
});
test('empty inbox shows the empty line', async ({ page }) => {
  await page.goto('/?inbox=empty');
  await expect(page.getByTestId('inbox-count')).toHaveText('0 to read.');
  await expect(page.getByTestId('inbox-empty')).toHaveText('No open pull requests.');
});
test('select, extend, clear', async ({ page }) => {
  await openTwelve(page);
  await page.getByTestId('ln-additions-7').tap();
  await expect(page.getByTestId('selection-label')).toHaveText('7');
  await page.getByTestId('ln-additions-8').tap();
  await expect(page.getByTestId('selection-label')).toHaveText('7–8');
  await page.getByTestId('ln-additions-7').tap();
  await expect(page.getByTestId('pill-clear')).toHaveCount(0);
});
test('composer adds a note', async ({ page }) => {
  await openTwelve(page);
  await page.getByTestId('ln-additions-7').tap();
  await page.getByTestId('pill-note').tap();
  await page.getByTestId('composer-input').fill('Check the cap.');
  await page.getByTestId('composer-add').tap();
  await expect(page.getByTestId('note-1')).toBeVisible();
  await expect(page.getByTestId('pill-notes-count')).toHaveText('2');
});
test('viewed collapses and tab switches', async ({ page }) => {
  await openTwelve(page);
  await page.getByTestId('file-0-viewed').tap();
  await expect(page.getByTestId('ln-additions-7')).toHaveCount(0);
  await page.getByTestId('file-0-viewed').tap();
  await expect(page.getByTestId('ln-additions-7')).toBeVisible();
  await page.getByTestId('tab-notes').tap();
  await expect(page.getByTestId('file-0-header')).toHaveCount(0);
});
test('PR #7 has its own title and diff, and no notes from #12', async ({ page }) => {
  await openTwelve(page);
  await page.getByTestId('ln-additions-7').tap();
  await page.getByTestId('pill-note').tap();
  await page.getByTestId('composer-input').fill('Only for twelve.');
  await page.getByTestId('composer-add').tap();
  await page.getByTestId('back').tap();
  await page.getByTestId('pr-row-7').tap();
  await expect(page.getByTestId('pr-title')).toHaveText(
    'Bump the CLI parser to a new major version');
  await expect(page.getByTestId('pill-notes-count')).toHaveText('0');
  await expect(page.getByTestId('ln-deletions-5')).toBeVisible();
});
test('the sixth inbox row can be scrolled to', async ({ page }) => {
  // The list once shrank to the screen and clipped #54: present in the DOM, unreachable by hand.
  await page.mouse.move(195, 400);
  await page.mouse.wheel(0, 4000);
  await expect(page.getByTestId('pr-row-54')).toBeInViewport({ ratio: 1 });
});
