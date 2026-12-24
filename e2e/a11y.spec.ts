import AxeBuilder from '@axe-core/playwright';
import { expect, Page, test } from '@playwright/test';
import { cell, openCase, row, texts } from './helpers';

const check = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page })
    .include('sg-grid')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => `${n.target} ${n.failureSummary}`).join(' | ')}`)).toEqual([]);
};
const spoken = (page: Page) => page.locator('.sg-footer .sg-hidden[role=status]');

for (const colorScheme of ['light', 'dark'] as const) {
  for (const width of [1400, 390]) {
    test(`WCAG 2.2 AA: all examples, ${colorScheme}, ${width}px`, async ({ page }) => {
      test.slow();
      await page.emulateMedia({ colorScheme });
      await page.setViewportSize({ width, height: 850 });
      for (const title of ['100,000', 'Tree', 'Pivot', 'Server', 'Live', 'Streaming', 'Events', 'Review']) {
        await openCase(page, title);
        await expect(page.locator('.sg-row').first()).toBeVisible();
        if (title === 'Live' || title === 'Streaming') await page.getByRole('button', { name: 'Pause' }).click();
        await check(page);
      }
    });
  }

  test(`WCAG 2.2 AA: editing, error, filter, details and empty, ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await openCase(page, '100,000');
    await cell(page, 2, 'amount').click();
    await page.keyboard.press('F2');
    await page.keyboard.type('-4');
    await page.keyboard.press('Enter');
    await expect(page.locator('.sg-editor')).toHaveAttribute('aria-invalid', 'true');
    await check(page);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog', { name: 'Details' })).toBeVisible();
    await check(page);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Filter: City' }).click();
    await check(page);
    await page.getByRole('dialog').getByText('Gent').click();
    await page.getByRole('button', { name: 'Apply' }).click();
    await page.getByRole('searchbox').fill('xyzxyz');
    await expect(page.getByText('No results')).toBeVisible();
    await check(page);
  });
}

test('screen reader hears name, help, level and position', async ({ page }) => {
  await openCase(page, 'Tree');
  const grid = page.getByRole('treegrid', { name: 'Business units' });
  await expect(grid).toHaveAccessibleDescription(/Arrow keys.*Alt with arrow keys/s);
  await grid.focus();
  const active = await grid.getAttribute('aria-activedescendant');
  await expect(page.locator(`#${active}`)).toContainText('Business unit 1');
  const building = row(page, 'u1-d2');
  await expect(building).toHaveAttribute('aria-level', '2');
  await expect(building).toHaveAttribute('aria-posinset', '2');
  await expect(building).toHaveAttribute('aria-setsize', '3');
});

test('sorting and moving are announced', async ({ page }) => {
  await openCase(page, 'Tree');
  await cell(page, 'u1', 'type').click();
  await page.keyboard.press('Alt+ArrowDown');
  await expect(spoken(page)).toHaveText('Row moved: Business unit 1');
  await page.locator('.sg-heading[data-column=name] .sg-sort').press('Enter');
  await expect(spoken(page)).toHaveText('Name: Ascending');
});

test('move and widen a column with only the keyboard, focus stays', async ({ page }) => {
  await openCase(page, '100,000');
  const button = page.locator('.sg-heading[data-column=number] .sg-sort');
  await button.press('Alt+ArrowRight');
  await expect(spoken(page)).toHaveText('Invoice: 3 of 9');
  await expect(button).toBeFocused();
  await button.press('Shift+ArrowRight');
  await expect(spoken(page)).toHaveText('Invoice: 170 px');
});

test('everything possible by dragging is also possible with separate clicks', async ({ page }) => {
  await openCase(page, '100,000');
  await row(page, 1).locator('.sg-grip').click();
  await expect(page.locator('.sg-hint')).toBeVisible();
  await cell(page, 3, 'number').click({ position: { x: 30, y: 34 } });
  expect((await texts(page, 'number')).slice(0, 3)).toEqual(['INV100001', 'INV100002', 'INV100000']);
  await row(page, 1).locator('.sg-grip').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.sg-hint')).toBeHidden();
  await page.getByRole('button', { name: 'Filter: City' }).click();
  await page.getByRole('button', { name: 'Move column back' }).click();
  const heads = await page.locator('.sg-heading').evaluateAll((h) => h.map((x) => (x as HTMLElement).dataset['column']));
  expect(heads.indexOf('city')).toBe(4);
});

test('high contrast: active cell has a real border', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await openCase(page, '100,000');
  await cell(page, 2, 'number').click();
  expect(await cell(page, 2, 'number').evaluate((e) => getComputedStyle(e).outlineStyle)).toBe('solid');
});
