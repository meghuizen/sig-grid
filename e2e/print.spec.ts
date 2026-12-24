import { expect, Page, test } from '@playwright/test';
import { cell, openCase, row, status } from './helpers';

/** Usable width of A4 with a 12 mm margin, in CSS pixels. */
const PAPER = { portrait: 703, landscape: 1032 };

async function paper(page: Page, width: number) {
  await page.setViewportSize({ width, height: 900 });
  await page.emulateMedia({ media: 'print', colorScheme: 'dark' });
  await page.evaluate(() => dispatchEvent(new Event('beforeprint')));
}
/** Cells whose content falls outside the cell or the paper. */
const cutOff = (page: Page) =>
  page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.sg-heading, .sg-row .sg-cell, .sg-total .sg-cell, .sg-detail dd')]
    .filter((e) => e.offsetParent && (e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > innerWidth + 1))
    .map((e) => e.textContent!.trim()));

for (const [name, width] of Object.entries(PAPER)) {
  for (const title of ['100,000', 'Tree', 'Pivot', 'Server', 'Live', 'Streaming', 'Events', 'Review']) {
    test(`${title} fits on ${name} paper, with all rows and without buttons`, async ({ page }) => {
      await openCase(page, title);
      await expect(page.locator('.sg-row').first()).toBeVisible();
      if (title === 'Live' || title === 'Streaming') await page.getByRole('button', { name: 'Pause' }).click();
      await paper(page, width);
      expect(await cutOff(page)).toEqual([]);
      const count = { '100,000': 2000, Tree: 507, Pivot: 4, Server: 100, Live: 50, Events: 1000, Review: 25 }[title] ?? Number((await status(page).textContent())!.replace(/\D/g, ''));
      expect(count).toBeGreaterThan(0);
      await expect(page.locator('.sg-row')).toHaveCount(count);
      // The text of an active filter is printed on purpose.
      expect(await page.locator('sg-grid button:visible:not(.sg-sort):not(.sg-chip > button:first-child)').count()).toBe(0);
      // Dark mode must not print light letters on white paper.
      const color = await page.locator('.sg-cell').first().evaluate((e) => getComputedStyle(e).color.match(/\d+/g)!.slice(0, 3).map(Number));
      expect(Math.max(...color)).toBeLessThan(90);
    });
  }
}

test('a wide font also fits on portrait paper', async ({ page }) => {
  await openCase(page, 'Server');
  await expect(page.locator('.sg-row').first()).toBeVisible();
  await page.addStyleTag({ content: 'sg-grid { --sg-font: 14px/1.4 "DejaVu Sans", Verdana, sans-serif; }' });
  await paper(page, PAPER.portrait);
  expect(await cutOff(page)).toEqual([]);
});

test('long text wraps and large numbers stay whole', async ({ page }) => {
  await openCase(page, '100,000');
  const text = 'International shipping company with regional offices, warehouses and an Informationtechnologyinfrastructure department at the rear';
  await cell(page, 2, 'name').click();
  await page.keyboard.press('F2');
  await page.keyboard.insertText(text);
  await page.keyboard.press('Enter');
  await paper(page, PAPER.portrait);
  await expect(cell(page, 2, 'name')).toContainText(text);
  expect(await cutOff(page)).toEqual([]);
  const lines = (id: number, column: string) =>
    cell(page, id, column).evaluate((e) => {
      const range = document.createRange();
      range.selectNodeContents(e.querySelector('.sg-ellipsis')!);
      return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
    });
  expect(await lines(2, 'name')).toBeGreaterThan(1);
  expect(await lines(2, 'amount')).toBe(1);
  expect(await lines(2, 'due')).toBe(1);
  expect(await lines(3, 'category')).toBe(1); // do not break a category name in the middle
});

test('search, filters and count are on paper', async ({ page }) => {
  await openCase(page, '100,000');
  await page.getByRole('button', { name: 'Filter: City' }).click();
  await page.getByRole('dialog').getByText('Gent').click();
  await page.getByRole('button', { name: 'Apply' }).click();
  await page.getByRole('searchbox').fill('insurance');
  await expect(page.locator('mark').first()).toBeVisible();
  await paper(page, PAPER.landscape);
  await expect(page.locator('.sg-print')).toContainText('Search: "insurance"');
  await expect(page.locator('.sg-print')).toContainText(/Rows: \d+ of 100,000/);
  await expect(page.locator('.sg-chip')).toContainText('City is Gent');
});

test('open details are printed separately', async ({ page }) => {
  await openCase(page, '100,000');
  await cell(page, 3, 'number').dblclick();
  await expect(page.getByRole('dialog')).toBeVisible();
  await paper(page, PAPER.portrait);
  await expect(page.locator('.sg-scroller')).toBeHidden();
  await expect(page.locator('dl')).toContainText('INV100002');
  expect(await cutOff(page)).toEqual([]);
});

test('after printing everything is back in the same place', async ({ page }) => {
  await openCase(page, '100,000');
  const scroller = page.locator('.sg-scroller');
  await scroller.evaluate((e) => (e.scrollTop = 40_000));
  await expect(row(page, 1001)).toBeVisible();
  await page.pdf();
  await expect(row(page, 1001)).toBeInViewport();
  expect(await scroller.evaluate((e) => e.scrollTop)).toBe(40_000);
  expect(await page.locator('.sg-row').count()).toBeLessThan(45);
});
