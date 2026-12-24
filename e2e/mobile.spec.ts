import { CDPSession, expect, Page, test } from '@playwright/test';
import { cell, openCase, row, scrollUntil, status, texts } from './helpers';

const noSidewaysScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('sg-grid.sg-cards .sg-scroller')].every((e) => e.scrollWidth <= e.clientWidth));
const touch = (client: CDPSession, type: 'touchStart' | 'touchMove' | 'touchEnd', x: number, y: number) =>
  client.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });

test('fits the screen: cards on a phone, table on a tablet', async ({ page }) => {
  for (const title of ['100,000', 'Tree', 'Pivot', 'Server', 'Live', 'Streaming', 'Events', 'Review']) {
    const errors = await openCase(page, title);
    const cards = page.viewportSize()!.width < 600 && title !== 'Pivot';
    await expect(page.locator('sg-grid')).toHaveClass(cards ? /sg-cards/ : /^(?!.*sg-cards)/);
    await expect(page.locator('.sg-row').first()).toBeVisible();
    expect(await noSidewaysScroll(page), title).toBe(true);
    expect(errors).toEqual([]);
  }
});

test('rotating the screen keeps your position', async ({ page }) => {
  await openCase(page, '100,000');
  const size = page.viewportSize()!;
  await page.locator('.sg-scroller').evaluate((e) => (e.scrollTop = e.scrollHeight / 2));
  await expect(row(page, 50005)).toBeAttached();
  await page.setViewportSize({ width: size.height, height: Math.max(size.width, 420) });
  await expect(row(page, 50005)).toBeAttached();
});

test('tapping the pencil edits', async ({ page }) => {
  await openCase(page, '100,000');
  await cell(page, 1, 'name').getByRole('button', { name: /Edit/ }).tap();
  await page.locator('.sg-editor').fill('From mobile');
  await page.keyboard.press('Enter');
  await expect(cell(page, 1, 'name')).toContainText('From mobile');
});

test('double tap opens details', async ({ page }) => {
  await openCase(page, '100,000');
  await cell(page, 2, 'city').dblclick();
  const dialog = page.getByRole('dialog', { name: 'Details' });
  await expect(dialog).toContainText('INV100001');
  const box = (await dialog.boundingBox())!;
  expect(box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  await dialog.getByRole('button', { name: 'Close' }).tap();
  await expect(dialog).toBeHidden();
});

test('sorting and filtering also work without a header', async ({ page }) => {
  await openCase(page, '100,000');
  if (await page.locator('sg-grid.sg-cards').count()) {
    await page.getByLabel('Sort').selectOption({ label: 'City' });
    await page.getByRole('combobox', { name: 'Filter' }).selectOption({ label: 'City' });
  } else {
    await page.locator('.sg-heading[data-column=city] .sg-sort').tap();
    await page.getByRole('button', { name: 'Filter: City' }).tap();
  }
  await page.getByRole('dialog').getByText('Gent').tap();
  const apply = page.getByRole('button', { name: 'Apply' });
  await expect(apply).toBeInViewport();
  await apply.tap();
  await expect.poll(async () => new Set(await texts(page, 'city'))).toEqual(new Set(['Gent']));
});

test('dragging with a finger works on the handle, elsewhere the list scrolls', async ({ page }) => {
  await openCase(page, '100,000');
  const client = await page.context().newCDPSession(page);
  const from = (await row(page, 1).locator('.sg-grip').boundingBox())!;
  const to = (await row(page, 2).boundingBox())!;
  const x = from.x + from.width / 2;
  await touch(client, 'touchStart', x, from.y + 15);
  // On a low screen the target is out of view; the list must then scroll along at the edge.
  const list = (await page.locator('.sg-scroller').boundingBox())!;
  const end = Math.min(to.y + to.height - 8, list.y + list.height - 4);
  for (let i = 1; i <= 5; i++) await touch(client, 'touchMove', x, from.y + 15 + ((end - from.y - 15) * i) / 5);
  await expect(page.locator('.sg-row.sg-drop-after')).toBeVisible();
  await touch(client, 'touchEnd', 0, 0);
  const top = async (id: number) => (await row(page, id).boundingBox())!.y;
  await expect.poll(async () => (await top(2)) < (await top(1))).toBe(true);

  const scrollTop = () => page.locator('.sg-scroller').evaluate((e) => e.scrollTop);
  const start = await scrollTop();
  const body = (await page.locator('.sg-scroller').boundingBox())!;
  const y = body.y + body.height * 0.8;
  await touch(client, 'touchStart', body.x + body.width / 2, y);
  for (let i = 1; i <= 8; i++) await touch(client, 'touchMove', body.x + body.width / 2, y - i * 15);
  await touch(client, 'touchEnd', 0, 0);
  await expect.poll(scrollTop).toBeGreaterThan(start + 30);
});

test('server: infinite scrolling works with cards', async ({ page }) => {
  await openCase(page, 'Server');
  await expect(row(page, 1)).toBeVisible();
  for (const id of [100, 200]) {
    await scrollUntil(page, id);
  }
  await expect(status(page)).toHaveText(/\d+\+/);
});
