import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  reporter: 'list',
  timeout: 25000,
  workers: 2,
  use: {
    baseURL: process.env.ARGENTIA_URL || 'http://127.0.0.1:8088/',
    channel: process.env.BROWSER_CHANNEL || undefined,
    screenshot: 'only-on-failure',
    viewport: { width: 1440, height: 980 },
    locale: 'fr-FR',
  },
});
