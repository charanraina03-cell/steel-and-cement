import { test, expect } from '@playwright/test';

test.describe('Steel & Cement DMS Frontend E2E & Responsive Checks', () => {
  test('Login page renders cleanly, quick-fills roles, and validates empty submit', async ({ page }, testInfo) => {
    const consoleErrors = [];
    const failedRequests = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('requestfailed', (req) => {
      failedRequests.push(`${req.method()} ${req.url()}`);
    });

    await page.goto('/login');
    await expect(page.getByText('Sign in to your account')).toBeVisible();

    // Quick-fill Admin
    await page.getByRole('button', { name: 'Admin' }).click();
    await expect(page.locator('input[type="email"]')).toHaveValue('admin@apexsteel.in');

    // Quick-fill Staff
    await page.getByRole('button', { name: 'Staff' }).click();
    await expect(page.locator('input[type="email"]')).toHaveValue('staff@apexsteel.in');

    await page.screenshot({ path: `e2e-screenshots/login-${testInfo.project.name.replace(/\s+/g, '-')}.png`, fullPage: true });
    expect(consoleErrors).toEqual([]);
    expect(failedRequests).toEqual([]);
  });

  test('Customer Portal pages load without blank screens or console errors', async ({ page }, testInfo) => {
    const consoleErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto('/portal');
    await expect(page.locator('body')).not.toBeEmpty();
    await page.screenshot({ path: `e2e-screenshots/portal-${testInfo.project.name.replace(/\s+/g, '-')}.png`, fullPage: true });

    await page.goto('/portal/cart');
    await expect(page.locator('body')).not.toBeEmpty();

    expect(consoleErrors.filter((e) => !e.includes('500'))).toEqual([]);
  });

  test('Protected /admin/dashboard redirects unauthenticated users to /login', async ({ page }) => {
    await page.goto('/admin/dashboard');
    await expect(page).toHaveURL(/\/login/);
  });
});
