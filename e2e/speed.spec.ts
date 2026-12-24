import { expect, test } from '@playwright/test';
import { openCase, status } from './helpers';

/** Generous limits: this catches a regression, it is not a benchmark. The measured times are in the output. */
test('100,000 rows stay fast', async ({ page }) => {
  await openCase(page, '100,000');
  const measure = (selector: string, action: 'click' | string) =>
    page.evaluate(async ([selector, action]) => {
      const element = document.querySelector<HTMLInputElement>(selector)!;
      const start = performance.now();
      if (action === 'click') element.click();
      else {
        element.value = action;
        element.dispatchEvent(new Event('input'));
        // With many rows the grid waits 120 ms for the next letter; that is included.
        await new Promise((r) => setTimeout(r, 121));
      }
      await new Promise((r) => requestAnimationFrame(() => setTimeout(r)));
      return Math.round(performance.now() - start);
    }, [selector, action]);
  const times: Record<string, number> = {
    'sort by text': await measure('.sg-heading[data-column=name] .sg-sort', 'click'),
    'sort by number': await measure('.sg-heading[data-column=amount] .sg-sort', 'click'),
    'first search (builds index, incl. 120 ms wait)': await measure('input[type=search]', 'insu'),
    'next search (incl. 120 ms wait)': await measure('input[type=search]', 'insurance amstrdam'),
  };
  times['scrolling, longest frame'] = await page.evaluate(async () => {
    const input = document.querySelector<HTMLInputElement>('input[type=search]')!;
    input.value = '';
    input.dispatchEvent(new Event('input'));
    await new Promise((r) => setTimeout(r, 300));
    const scroller = document.querySelector('.sg-scroller')!;
    let longest = 0;
    let last = performance.now();
    for (let i = 0; i < 60; i++) {
      scroller.scrollTop += 1500;
      await new Promise(requestAnimationFrame);
      const now = performance.now();
      longest = Math.max(longest, now - last);
      last = now;
    }
    return Math.round(longest);
  });
  console.log(times);
  await expect(status(page)).toHaveText('Rows: 100,000');
  for (const [name, ms] of Object.entries(times)) expect(ms, name).toBeLessThan(3000);
});
