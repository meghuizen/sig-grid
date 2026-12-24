import { Page, test } from '@playwright/test';
import { cell, openCase } from './helpers';

const DESKTOP = { width: 1200, height: 620 };

async function open(page: Page, title: string) {
  await openCase(page, title);
}

const shoot = async (page: Page, name: string) => {
  await page.waitForTimeout(400);
  await page.locator('sg-grid').screenshot({ path: `docs/images/${name}.png` });
};

test.use({ viewport: DESKTOP, colorScheme: 'light' });

test('grid', async ({ page }) => {
  await open(page, '100,000');
  await page.locator('input[type=search]').fill('amstrdam');
  await shoot(page, 'grid');
});

test('tree', async ({ page }) => {
  await open(page, 'Tree');
  await cell(page, 'u1-d1', 'name').click();
  await shoot(page, 'tree');
});

test('pivot', async ({ page }) => {
  await open(page, 'Pivot');
  await shoot(page, 'pivot');
});

test('selection', async ({ page }) => {
  await open(page, 'Events');
  const boxes = page.locator('.sg-row input.sg-select:enabled');
  await boxes.nth(0).click();
  await boxes.nth(2).click({ modifiers: ['Shift'] });
  await shoot(page, 'selection');
});

test.describe('dark theme', () => {
  test.use({ colorScheme: 'dark' });
  test('dark', async ({ page }) => {
    await open(page, '100,000');
    await shoot(page, 'dark');
  });
});

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 760 }, isMobile: true, hasTouch: true });
  test('mobile', async ({ page }) => {
    await open(page, '100,000');
    await shoot(page, 'mobile');
  });
});
