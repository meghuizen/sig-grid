import { expect, Page, test } from '@playwright/test';
import { createServer, ServerResponse } from 'node:http';
import { AddressInfo } from 'node:net';
import { cell, openCase, row, status, texts } from './helpers';

const payment = (id: number, change: object = {}) => ({ id, time: '10:00:00', payer: `Payer ${id}`, payee: 'Harbour Bank', amount: id, status: 'pending', ...change });
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => payment(from + i));
const connection = (page: Page) => page.getByRole('status', { name: 'Connection' });
const top = (page: Page) => page.locator('.sg-scroller').evaluate((e) => e.scrollTop);

/** A real HTTP server that keeps the response open. The test decides what is sent and when. */
async function open(page: Page) {
  const clients: ServerResponse[] = [];
  const server = createServer((_, response) => {
    response.writeHead(200, { 'content-type': 'application/x-ndjson', 'access-control-allow-origin': '*' });
    response.flushHeaders();
    clients.push(response);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  await page.addInitScript((url) => Object.assign(globalThis, { streamUrl: url }), `http://127.0.0.1:${(server.address() as AddressInfo).port}`);
  const errors = await openCase(page, 'Streaming');
  await expect.poll(() => clients.length).toBe(1);
  return {
    clients,
    errors,
    send: (change: object) => void clients.at(-1)!.write(JSON.stringify(change) + '\n'),
    close: () => { server.closeAllConnections(); server.close(); },
  };
}

test('shows a list from a streaming server while it is still arriving', async ({ page }) => {
  const server = await open(page);
  await expect(connection(page)).toHaveText('connecting');
  server.send({ rows: range(1, 3) });
  await expect(status(page)).toHaveText('Rows: 3');
  expect(await texts(page, 'payer')).toEqual(['Payer 3', 'Payer 2', 'Payer 1']);
  server.send({ rows: [payment(2, { status: 'settled' }), payment(4)], removed: [1] });
  await expect(cell(page, 2, 'status')).toHaveText('Settled');
  expect(await texts(page, 'payer')).toEqual(['Payer 4', 'Payer 3', 'Payer 2']);

  // Search and sort also apply to rows that arrive later.
  await page.locator('.sg-heading[data-column=amount] .sg-sort').click();
  await page.getByRole('searchbox').fill('harbour');
  server.send({ rows: [payment(5, { amount: 2.5 }), payment(6, { payee: 'Other' })] });
  await expect(status(page)).toHaveText('Rows: 4 of 5');
  expect(await texts(page, 'payer')).toEqual(['Payer 2', 'Payer 5', 'Payer 3', 'Payer 4']);
  server.clients[0].end();
  await expect(connection(page)).toHaveText('closed');
  expect(server.errors).toEqual([]);
  server.close();
});

test('keeps your place while rows arrive above it, also while editing', async ({ page }) => {
  const server = await open(page);
  server.send({ rows: range(1, 900) });
  await expect(status(page)).toHaveText('Rows: 900');
  await page.locator('.sg-scroller').evaluate((e) => (e.scrollTop = 4010));
  await expect(row(page, 795)).toBeVisible();
  const before = (await row(page, 795).boundingBox())!.y;
  await cell(page, 795, 'payee').click();
  await page.keyboard.press('F2');
  await page.keyboard.type('Corrected');

  server.send({ rows: range(901, 950) });
  await expect(status(page)).toHaveText('Rows: 950');
  await expect.poll(async () => (await row(page, 795).boundingBox())!.y).toBe(before);
  expect(await top(page)).toBe(4010 + 50 * 40);
  // Above the limit of 1,000 the oldest rows drop off.
  server.send({ rows: range(951, 1100) });
  await expect(status(page)).toHaveText('Rows: 1,000');
  await expect.poll(async () => (await row(page, 795).boundingBox())!.y).toBe(before);
  await page.keyboard.press('Enter');
  await expect(cell(page, 795, 'payee')).toHaveText('Corrected');

  // At the top you do follow the newest rows.
  await page.locator('.sg-scroller').evaluate((e) => (e.scrollTop = 0));
  await expect(row(page, 1100)).toBeVisible();
  server.send({ rows: range(1101, 1102) });
  await expect(row(page, 1102)).toBeVisible();
  expect(await top(page)).toBe(0);
  server.close();
});

test('reconnects without losing or repeating rows, and can be paused', async ({ page }) => {
  const server = await open(page);
  server.send({ rows: range(1, 3) });
  await expect(status(page)).toHaveText('Rows: 3');
  server.clients[0].destroy();
  await expect(connection(page)).toHaveText('reconnecting');
  await expect(status(page)).toHaveText('Rows: 3');
  await expect.poll(() => server.clients.length).toBe(2);
  server.send({ reset: true, rows: range(2, 5) });
  await expect(status(page)).toHaveText('Rows: 4');
  await expect(connection(page)).toHaveText('open');

  await page.getByRole('button', { name: 'Pause' }).click();
  server.send({ rows: range(6, 8) });
  await page.getByRole('button', { name: 'Resume (3)' }).click();
  await expect(status(page)).toHaveText('Rows: 7');
  // Constant changes must not make a screen reader read the count over and over.
  await expect(status(page)).toHaveAttribute('aria-live', 'off');
  await page.getByRole('searchbox').fill('payer 7');
  await expect(status(page)).toHaveAttribute('aria-live', 'polite');
  server.close();
});
