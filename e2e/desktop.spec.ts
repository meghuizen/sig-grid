import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { cell, openCase, row, scrollUntil, status, texts } from './helpers';

test.describe('large table', () => {
  test('shows 100,000 rows with little DOM and reaches the last row', async ({ page }) => {
    const errors = await openCase(page, '100,000');
    await expect(status(page)).toHaveText('Rows: 100,000');
    await page.locator('.sg-scroller').focus();
    await page.keyboard.press('Control+End');
    await expect(row(page, 100000)).toBeInViewport();
    expect(await page.locator('.sg-row').count()).toBeLessThan(45);
    expect(errors).toEqual([]);
  });

  test('sorts on one and on multiple columns, and off again', async ({ page }) => {
    await openCase(page, '100,000');
    const head = page.getByRole('columnheader', { name: 'Invoice' });
    await head.locator('.sg-sort').click();
    await expect(head).toHaveAttribute('aria-sort', 'ascending');
    await head.locator('.sg-sort').click();
    await expect(row(page, 100000)).toBeInViewport();
    await page.locator('.sg-heading[data-column=city] .sg-sort').click();
    await page.getByRole('columnheader', { name: 'Amount' }).locator('.sg-sort').click({ modifiers: ['Shift'] });
    expect(new Set(await texts(page, 'city'))).toEqual(new Set(['Amsterdam']));
    const usage = (await texts(page, 'amount')).filter(Boolean).map((t) => parseFloat(t.replace(',', '')));
    expect(usage).toEqual([...usage].sort((a, b) => a - b));
  });

  test('searches with a typo, highlights and reports counts', async ({ page }) => {
    await openCase(page, '100,000');
    await page.getByRole('searchbox').fill('insurance amstrdam');
    await expect(status(page)).toHaveText(/^Rows: [\d,]+ of 100,000$/);
    expect(new Set(await texts(page, 'city'))).toEqual(new Set(['Amsterdam']));
    await expect(page.locator('mark').first()).toBeVisible();
    await page.getByLabel('Allow typos').uncheck();
    await expect(page.getByText('No results')).toBeVisible();
    await page.getByRole('button', { name: 'Clear search' }).click();
    await expect(status(page)).toHaveText('Rows: 100,000');
  });

  test('filters by list and by range, with removable filters', async ({ page }) => {
    await openCase(page, '100,000');
    await page.getByRole('button', { name: 'Filter: City' }).click();
    await page.getByRole('dialog').getByText('Gent').click();
    await page.getByRole('button', { name: 'Apply' }).click();
    expect(new Set(await texts(page, 'city'))).toEqual(new Set(['Gent']));
    await page.getByRole('button', { name: 'Filter: Amount' }).click();
    await page.getByLabel('Condition').selectOption('between');
    await page.getByLabel('From', { exact: true }).fill('100');
    await page.getByLabel('To', { exact: true }).fill('200');
    await page.keyboard.press('Enter');
    const usage = (await texts(page, 'amount')).map((t) => parseFloat(t));
    expect(Math.min(...usage)).toBeGreaterThanOrEqual(100);
    expect(Math.max(...usage)).toBeLessThanOrEqual(200);
    await expect(page.locator('.sg-chip')).toHaveCount(2);
    await page.getByRole('button', { name: 'Clear all filters' }).click();
    await expect(status(page)).toHaveText('Rows: 100,000');
  });

  test('double-click and Enter open details, Escape closes', async ({ page }) => {
    await openCase(page, '100,000');
    await cell(page, 3, 'number').dblclick();
    const dialog = page.getByRole('dialog', { name: 'Details' });
    await expect(dialog).toContainText('INV100002');
    await expect(dialog.locator('img')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await cell(page, 5, 'number').click();
    await page.keyboard.press('Enter');
    await expect(dialog).toContainText('INV100004');
  });

  test('shows images', async ({ page }) => {
    await openCase(page, '100,000');
    await expect.poll(() => row(page, 1).locator('img').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  });

  test('drags rows and columns, and changes width', async ({ page }) => {
    await openCase(page, '100,000');
    const from = (await row(page, 1).locator('.sg-grip').boundingBox())!;
    const to = (await row(page, 4).boundingBox())!;
    await page.mouse.move(from.x + 8, from.y + 10);
    await page.mouse.down();
    await page.mouse.move(from.x + 8, to.y + to.height - 4, { steps: 5 });
    await expect(row(page, 4)).toHaveClass(/sg-drop-after/);
    await page.mouse.up();
    expect((await texts(page, 'number')).slice(0, 4)).toEqual(['INV100001', 'INV100002', 'INV100003', 'INV100000']);

    const heads = () => page.locator('.sg-heading').evaluateAll((h) => h.map((x) => (x as HTMLElement).dataset['column']));
    const city = (await page.locator('.sg-heading[data-column=city]').boundingBox())!;
    const serial = (await page.locator('.sg-heading[data-column=number]').boundingBox())!;
    await page.mouse.move(city.x + 30, city.y + 15);
    await page.mouse.down();
    await page.mouse.move(serial.x + 10, serial.y + 15, { steps: 5 });
    await page.mouse.up();
    expect((await heads()).slice(0, 3)).toEqual(['name', 'city', 'number']);
    await expect(page.locator('.sg-heading[data-column=city]')).not.toHaveAttribute('aria-sort');

    const grip = (await page.locator('.sg-heading[data-column=city] .sg-resize').boundingBox())!;
    await page.mouse.move(grip.x + 4, grip.y + 5);
    await page.mouse.down();
    await page.mouse.move(grip.x + 64, grip.y + 5, { steps: 3 });
    await page.mouse.up();
    expect((await page.locator('.sg-heading[data-column=city]').boundingBox())!.width).toBeCloseTo(190, -1);
  });

  test('moving is disabled while sorting', async ({ page }) => {
    await openCase(page, '100,000');
    await page.getByRole('columnheader', { name: 'Invoice' }).locator('.sg-sort').click();
    await expect(row(page, 1).locator('.sg-grip')).toBeDisabled();
  });
});

test.describe('editing', () => {
  test('saves with Enter, cancels with Escape, validates input', async ({ page }) => {
    await openCase(page, '100,000');
    await cell(page, 2, 'amount').click();
    await page.keyboard.press('F2');
    await page.keyboard.type('12.5');
    await page.keyboard.press('Enter');
    await expect(cell(page, 2, 'amount')).toContainText('12.50');
    await expect(page.getByTestId('edit')).toHaveText('amount=12.5');
    await page.keyboard.press('F2');
    await page.keyboard.type('-4');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('alert')).toHaveText('Must be 0 or higher');
    await page.keyboard.press('Escape');
    await expect(cell(page, 2, 'amount')).toContainText('12.50');
  });

  test('typing replaces, Tab goes to the next editable cell', async ({ page }) => {
    await openCase(page, '100,000');
    await cell(page, 2, 'name').click();
    await page.keyboard.type('Updated');
    await page.keyboard.press('Tab');
    await expect(cell(page, 2, 'name')).toContainText('Updated');
    await expect(cell(page, 2, 'category').locator('select')).toBeFocused();
    await cell(page, 2, 'category').locator('select').selectOption({ label: 'Hardware' });
    await page.keyboard.press('Enter');
    await expect(cell(page, 2, 'category')).toContainText('Hardware');
  });

  test('edits date and checkbox', async ({ page }) => {
    await openCase(page, '100,000');
    await cell(page, 2, 'due').hover();
    await cell(page, 2, 'due').getByRole('button').click();
    await page.locator('.sg-editor').fill('2025-12-31');
    await page.keyboard.press('Enter');
    await expect(cell(page, 2, 'due')).toContainText('31/12/2025');
    const box = cell(page, 2, 'approved').getByRole('checkbox');
    const before = await box.isChecked();
    await cell(page, 2, 'approved').click({ position: { x: 60, y: 20 } });
    await page.keyboard.press('Space');
    await expect(box).toBeChecked({ checked: !before });
  });

  test('input is kept when you scroll away', async ({ page }) => {
    await openCase(page, '100,000');
    await cell(page, 2, 'name').click();
    await page.keyboard.type('Partial');
    await page.locator('.sg-scroller').evaluate((e) => (e.scrollTop = 200_000));
    await expect(row(page, 5001)).toBeVisible();
    await page.locator('.sg-scroller').evaluate((e) => (e.scrollTop = 0));
    await expect(cell(page, 2, 'name').locator('input')).toHaveValue('Partial');
  });
});

test.describe('tree', () => {
  test('expands and collapses with mouse and keyboard', async ({ page }) => {
    await openCase(page, 'Tree');
    await expect(row(page, 'u1-d1-p1-t1')).toBeVisible();
    await row(page, 'u1').getByRole('button', { name: 'Collapse' }).click();
    await expect(row(page, 'u1-d1')).toHaveCount(0);
    await cell(page, 'u1', 'name').click({ position: { x: 200, y: 20 } });
    await page.keyboard.press('ArrowRight');
    await expect(row(page, 'u1-d1')).toBeVisible();
    await expect(row(page, 'u1')).toHaveAttribute('aria-expanded', 'true');
  });

  test('searching shows the ancestors of a match', async ({ page }) => {
    await openCase(page, 'Tree');
    await page.getByRole('searchbox').fill('controling');
    await expect(row(page, 'u1-d1-p1-t2')).toBeVisible();
    await expect(row(page, 'u1-d1-p1-t1')).toHaveCount(0);
    await page.getByLabel('Allow typos').uncheck();
    await page.getByRole('searchbox').fill('controlling 477.2.1');
    await expect(row(page, 'u477-d2-p1-t2')).toBeVisible();
    expect(await page.locator('.sg-row').count()).toBe(4);
    await row(page, 'u477').getByRole('button', { name: 'Collapse' }).click();
    await expect(page.locator('.sg-row')).toHaveCount(1);
  });

  test('drags a department to another division, but no business unit into a business unit', async ({ page }) => {
    await openCase(page, 'Tree');
    const drag = async (source: string, target: string) => {
      const a = (await row(page, source).locator('.sg-grip').boundingBox())!;
      const b = (await row(page, target).boundingBox())!;
      await page.mouse.move(a.x + 8, a.y + 10);
      await page.mouse.down();
      await page.mouse.move(a.x + 8, b.y + b.height / 2, { steps: 5 });
    };
    await drag('u1-d1-p1', 'u1-d2');
    await expect(row(page, 'u1-d2')).toHaveClass(/sg-drop-inside/);
    await page.mouse.up();
    await expect(row(page, 'u1-d1-p1')).toHaveAttribute('aria-level', '3');
    const order = await page.locator('.sg-row').evaluateAll((r) => r.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top).map((x) => (x as HTMLElement).dataset['row']));
    expect(order.indexOf('u1-d1-p1')).toBeGreaterThan(order.indexOf('u1-d2'));
    await drag('u3', 'u2');
    await expect(row(page, 'u2')).not.toHaveClass(/sg-drop/);
    await page.keyboard.press('Escape');
    await page.mouse.up();
  });

  test('moves with the keyboard', async ({ page }) => {
    await openCase(page, 'Tree');
    await cell(page, 'u1', 'type').click();
    await page.keyboard.press('Alt+ArrowDown');
    expect((await texts(page, 'name')).slice(0, 2)).toEqual(['Business unit 2', 'Business unit 1']);
  });
});

test('pivot: totals add up and double-click shows source rows', async ({ page }) => {
  await openCase(page, 'Pivot');
  await page.getByLabel('Value').selectOption('count');
  await page.getByLabel('Columns').selectOption('status');
  const number = (text: string | null) => Number(text!.replace(/\D/g, ''));
  const parts = await page.locator('.sg-row .sg-cell:last-child').allTextContents();
  const total = number(await page.locator('.sg-total .sg-cell:last-child').textContent());
  expect(parts.map(number).reduce((a, b) => a + b)).toBe(total);
  await page.locator('.sg-row').first().locator('.sg-cell').nth(1).dblclick();
  const detail = page.getByRole('dialog', { name: 'Details' });
  await expect(detail.locator('sg-grid .sg-row').first()).toBeVisible();
  await expect(detail.getByRole('heading')).toHaveText('BE');
});

test.describe('server', () => {
  for (const mode of ['afterId', 'token'] as const) {
    test(`${mode}: loads more while scrolling without gaps`, async ({ page }) => {
      await openCase(page, 'Server');
      await page.getByLabel('Loading method').selectOption(mode);
      await expect(row(page, 1)).toBeVisible();
      for (const id of [100, 200, 300]) {
        await scrollUntil(page, id);
      }
      await expect(status(page)).toHaveText(mode === 'afterId' ? /Rows: \d+\+/ : /Rows: \d+ of 25,000/);
      await page.getByRole('searchbox').fill('gent');
      await expect.poll(async () => new Set(await texts(page, 'city'))).toEqual(new Set(['Gent']));
      expect(await page.locator('.sg-scroller').evaluate((e) => e.scrollTop)).toBe(0);
    });
  }

  test('browses by page and recovers from an error', async ({ page }) => {
    await openCase(page, 'Server');
    await page.getByLabel('Loading method').selectOption('page');
    await expect(page.locator('.sg-page')).toHaveText('Page 1 of 250');
    await page.getByRole('button', { name: 'Next page' }).click();
    await expect(row(page, 101)).toBeVisible();
    await page.getByRole('button', { name: 'request fail' }).click();
    await page.getByRole('button', { name: 'Last page' }).click();
    await expect(page.getByRole('alert')).toBeInViewport();
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(row(page, 24901)).toBeVisible();
  });
});

test('live data: editing and paging keep working', async ({ page }) => {
  await openCase(page, 'Live');
  await cell(page, 2, 'name').click();
  await page.keyboard.type('During updates');
  const before = await texts(page, 'price');
  await expect.poll(() => texts(page, 'price')).not.toEqual(before);
  await expect(cell(page, 2, 'name').locator('input')).toHaveValue('During updates');
  await page.keyboard.press('Enter');
  await expect(cell(page, 2, 'name')).toContainText('During updates');
  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(row(page, 51)).toBeVisible();
});

for (const mode of ['afterId', 'token', 'page']) {
  test(`exports all rows from the server, not only the loaded ones (${mode})`, async ({ page }) => {
    await openCase(page, 'Server');
    await page.getByLabel('Loading method').selectOption(mode);
    await expect(row(page, 1)).toBeVisible();
    const wait = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export CSV' }).click();
    const lines = readFileSync(await (await wait).path(), 'utf8').trim().split('\r\n');
    expect(lines).toHaveLength(25_001);
    expect(new Set(lines).size).toBe(25_001);
  });
}

test('switches language, number format and reading direction', async ({ page }) => {
  await openCase(page, '100,000');
  await page.locator('#language').selectOption('nl-NL');
  await expect(page.getByRole('searchbox')).toHaveAttribute('placeholder', 'Zoeken');
  await expect(status(page)).toHaveText('Rijen: 100.000');
  await page.locator('#language').selectOption('ar-EG');
  await expect(page.locator('sg-grid')).toHaveAttribute('dir', 'rtl');
  const first = (await page.locator('.sg-heading').first().boundingBox())!;
  const second = (await page.locator('.sg-heading').nth(1).boundingBox())!;
  expect(first.x).toBeGreaterThan(second.x);
});

test('runs without zone.js', async ({ page }) => {
  await openCase(page, '100,000');
  expect(await page.evaluate(() => 'Zone' in window)).toBe(false);
});

test('exports filtered rows to CSV and Excel', async ({ page }) => {
  await openCase(page, '100,000');
  await page.getByRole('searchbox').fill('INV100007');
  await expect(page.locator('.sg-row')).toHaveCount(1);
  const save = async (name: string) => {
    const wait = page.waitForEvent('download');
    await page.getByRole('button', { name }).click();
    return (await wait).path();
  };
  const csv = readFileSync(await save('Export CSV'), 'utf8').trim().split('\r\n');
  expect(csv).toHaveLength(2);
  expect(csv[0]).toContain('Customer,Invoice');
  expect(csv[1]).toContain('INV100007');
  expect(readFileSync(await save('Export Excel')).subarray(0, 2).toString()).toBe('PK');
});
