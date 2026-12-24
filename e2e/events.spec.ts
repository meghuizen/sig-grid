import { expect, Page, test } from '@playwright/test';
import { cell, openCase, row } from './helpers';

const log = (page: Page) => page.getByRole('list', { name: 'Event log' }).getByRole('listitem');
/** Names of the events since the previous call, oldest first. */
function recorder(page: Page) {
  let seen = 0;
  return async () => {
    const all = (await log(page).allTextContents()).map((text) => text.trim()).filter((text) => text !== 'No events yet').reverse();
    const fresh = all.slice(seen);
    seen = all.length;
    return fresh;
  };
}

test.beforeEach(async ({ page }) => {
  expect(await openCase(page, 'Events')).toEqual([]);
});

test('selects with checkboxes, Shift, keyboard and select all', async ({ page }) => {
  const boxes = page.locator('.sg-row input.sg-select:enabled');
  const count = page.locator('.sg-count');
  await boxes.nth(0).click();
  await expect(count).toHaveText('Selected: 1');
  await boxes.nth(3).click({ modifiers: ['Shift'] });
  await expect(count).toHaveText('Selected: 4');
  await expect(page.locator('.sg-row[aria-selected=true]')).toHaveCount(4);
  await expect(page.getByLabel('Select all')).toHaveJSProperty('indeterminate', true);

  // The keyboard keeps working after a click on a checkbox.
  await page.keyboard.press('Space');
  await expect(count).toHaveText('Selected: 3');
  await page.keyboard.press('Control+a');
  const all = Number((await count.textContent())!.replace(/\D/g, ''));
  expect(all).toBeGreaterThan(300);
  await expect(page.getByLabel('Select all')).toBeChecked();
  await page.getByLabel('Select all').uncheck();
  await expect(count).toBeHidden();
  expect(await page.locator('.sg-row input.sg-select:disabled').count()).toBeGreaterThan(0);
});

test('reports clicks, details and the context menu', async ({ page }) => {
  const events = recorder(page);
  await cell(page, 2, 'city').click();
  expect((await events()).map((e) => e.split(' ')[0])).toEqual(['cellFocus', 'cellClick', 'rowClick']);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await expect(log(page).first()).toHaveText('rowClose INV100001');
  expect(await events()).toEqual(['rowOpen INV100001', 'rowClose INV100001']);
  await cell(page, 3, 'number').click({ button: 'right' });
  expect(await events()).toEqual(['cellContextMenu INV100002, number']);
});

test('makes the first cell active with the keyboard, also after a press beside the rows', async ({ page }) => {
  const events = recorder(page);
  await page.getByRole('searchbox').fill('INV100001');
  await expect(page.locator('.sg-row')).toHaveCount(1);
  await events();
  const list = (await page.locator('.sg-scroller').boundingBox())!;
  await page.mouse.click(list.x + 200, list.y + list.height - 20);
  expect(await events()).toEqual([]);
  await page.keyboard.press('ArrowRight');
  expect(await events()).toEqual(['cellFocus INV100001, name', 'cellFocus INV100001, number']);
});

test('reports the start and end of editing, saved or not', async ({ page }) => {
  await cell(page, 2, 'amount').click();
  const events = recorder(page);
  await events();
  await page.keyboard.press('F2');
  await page.keyboard.type('12');
  await page.keyboard.press('Enter');
  const saved = await events();
  expect(saved.map((e) => e.split(' ')[0])).toEqual(['editStart', 'cellEdit', 'editStop']);
  expect(saved[2]).toBe('editStop saved');
  await page.keyboard.press('F2');
  await page.keyboard.press('Escape');
  expect(await events()).toEqual(['editStart amount', 'editStop not saved']);
});

test('reports a moved and a resized column once', async ({ page }) => {
  const events = recorder(page);
  const button = page.locator('.sg-heading[data-column=number] .sg-sort');
  await button.press('Alt+ArrowRight');
  expect(await events()).toEqual(['columnMove number: 1 > 2']);
  const grip = (await page.locator('.sg-heading[data-column=number] .sg-resize').boundingBox())!;
  await page.mouse.move(grip.x + 4, grip.y + 5);
  await page.mouse.down();
  await page.mouse.move(grip.x + 44, grip.y + 5, { steps: 5 });
  await page.mouse.up();
  expect(await events()).toEqual(['columnResize number: 190']);
});

test('reports a moved row', async ({ page }) => {
  await cell(page, 1, 'city').click();
  const events = recorder(page);
  await events();
  await page.keyboard.press('Alt+ArrowDown');
  expect(await events()).toEqual(['rowMove INV100000 after INV100001']);
  await expect(row(page, 1)).toBeVisible();
});
