import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  workers: 3,
  use: { baseURL: 'http://127.0.0.1:4300', locale: 'en-GB', trace: 'retain-on-failure' },
  webServer: { command: 'pnpm exec http-server dist/demo/browser -p 4300 -s', url: 'http://127.0.0.1:4300', reuseExistingServer: !process.env['CI'] },
  projects: [
    { name: 'desktop', testMatch: ['a11y.spec.ts', 'desktop.spec.ts', 'events.spec.ts', 'print.spec.ts', 'review.spec.ts', 'speed.spec.ts', 'stream.spec.ts'], use: { viewport: { width: 1400, height: 900 } } },
    { name: 'tablet', testMatch: 'mobile.spec.ts', use: { ...devices['Galaxy Tab S4'] } },
    { name: 'phone', testMatch: 'mobile.spec.ts', use: { ...devices['Pixel 7'] } },
    { name: 'small-phone', testMatch: 'mobile.spec.ts', use: { ...devices['Pixel 7'], viewport: { width: 320, height: 568 } } },
  ],
});
