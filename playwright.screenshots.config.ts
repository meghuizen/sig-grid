import { defineConfig } from '@playwright/test';
import base from './playwright.config';

/** `pnpm screenshots` recreates the README images. */
export default defineConfig({
  testDir: 'e2e',
  testMatch: 'screenshots.ts',
  webServer: base.webServer,
  use: { baseURL: base.use?.baseURL, locale: 'en-GB', deviceScaleFactor: 2 },
});
