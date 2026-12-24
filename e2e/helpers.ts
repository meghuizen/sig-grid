import { expect, Page } from '@playwright/test';

export async function openCase(page: Page, title: string) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Examples' }).getByRole('button', { name: title }).click();
  await expect(page.locator('sg-grid')).toBeVisible();
  return errors;
}
export const row = (page: Page, id: string | number) => page.locator(`.sg-row[data-row="${id}"]`);
export const cell = (page: Page, id: string | number, column: string) => row(page, id).locator(`[data-column="${column}"]`);
export const status = (page: Page) => page.locator('.sg-footer > span[role=status]').first();
/** Rows in the order on screen. */
export const texts = (page: Page, column: string) =>
  page.locator('.sg-row').evaluateAll(
    (rows, id) => rows
      .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)
      .map((r) => r.querySelector(`[data-column="${id}"] .sg-ellipsis`)?.textContent?.trim() ?? ''),
    column,
  );
/** Keeps scrolling down until a row is loaded, as a user would. */
export const scrollUntil = (page: Page, id: number) =>
  expect.poll(async () => {
    await page.locator('.sg-scroller').evaluate(async (e) => {
      e.scrollTop = e.scrollHeight;
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    });
    return row(page, id).count();
  }).toBe(1);
