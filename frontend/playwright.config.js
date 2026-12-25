import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 30000,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    baseURL: process.env.E2E_BASE_URL || 'http://localhost:5173',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'Desktop Chrome', use: { browserName: 'chromium', viewport: { width: 1440, height: 900 } } },
    { name: 'Mobile Chrome', use: { browserName: 'chromium', viewport: { width: 390, height: 844 } } },
  ],
});
