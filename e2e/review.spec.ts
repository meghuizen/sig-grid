import { expect, Page, test } from '@playwright/test';
import { cell, openCase, row, texts } from './helpers';

const screen = (page: Page) => page.getByRole('region', { name: 'Review invoice' });
const button = (page: Page, name: string) => screen(page).getByRole('button', { name, exact: true });
const number = async (page: Page) => (await screen(page).getByRole('heading').textContent())!.split(':')[0];

test('works through a filtered and sorted list from a detail screen, while editing', async ({ page }) => {
  expect(await openCase(page, 'Review')).toEqual([]);
  const list = await texts(page, 'number');
  await page.locator('.sg-row').first().locator('[data-column=city]').dblclick();
  await expect(page.locator('sg-grid')).toBeHidden();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expect(button(page, 'Previous')).toBeDisabled();

  // Every invoice is marked as paid, so it leaves the filter. None may be skipped.
  for (let i = 0; i < 4; i++) {
    await expect.poll(() => number(page)).toBe(list[i]);
    await expect(screen(page).getByRole('status')).toHaveText(new RegExp(`^${i + 1} of `));
    await screen(page).getByLabel('Status').selectOption('paid');
    await button(page, 'Next').click();
  }
  await button(page, 'Previous').click();
  await expect.poll(() => number(page)).toBe(list[3]);
  await button(page, 'Next').click();
  await expect.poll(() => number(page)).toBe(list[4]);

  await button(page, 'Back to list').click();
  await expect(page.locator('sg-grid')).toBeVisible();
  await expect.poll(async () => (await texts(page, 'number'))[0]).toBe(list[4]);
  await expect(page.locator('.sg-current')).toContainText(list[4]);
});

test('continues on the next page and shows that row when you return', async ({ page }) => {
  await openCase(page, 'Review');
  await page.locator('.sg-row').first().locator('[data-column=city]').dblclick();
  for (let i = 0; i < 40; i++) {
    await button(page, 'Next').click();
    await expect(screen(page).getByRole('status')).toHaveText(new RegExp(`^${i + 2} of `));
  }
  await expect(screen(page).getByRole('status')).toHaveText(/^41 of /);
  const current = await number(page);
  await button(page, 'Back to list').click();
  await expect(page.locator('.sg-page')).toContainText('Page 2');
  await expect(page.locator('.sg-current')).toContainText(current);
  await expect(page.locator('.sg-current')).toBeInViewport({ ratio: 0.95 }); // The browser rounds the height of the list.
});

test('goes through the rows in the details dialog', async ({ page }) => {
  await openCase(page, '100,000');
  await cell(page, 1, 'city').dblclick();
  const dialog = page.locator('dialog[open]');
  const next = dialog.getByRole('button', { name: 'Next row' });
  const previous = dialog.getByRole('button', { name: 'Previous row' });
  await expect(previous).toHaveAttribute('aria-disabled', 'true');
  await expect(dialog).toContainText('1 of 100,000');
  await next.focus();
  await page.keyboard.press('Enter');
  await expect(dialog).toContainText('INV100001');
  await page.keyboard.press('Enter');
  await expect(dialog).toContainText('INV100002');
  await previous.click();
  await expect(dialog).toContainText('2 of 100,000');
  await page.keyboard.press('Escape');
  await expect(row(page, 2)).toHaveClass(/sg-current/);
});
