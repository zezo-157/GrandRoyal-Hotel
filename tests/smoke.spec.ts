import { test, expect } from '@playwright/test';

const publicPages = [
  '/',
  '/about',
  '/contact',
  '/executive-details',
  '/forgot-password',
  '/login',
  '/presidential-details',
  '/register',
  '/room-details',
  '/rooms'
];

for (const route of publicPages) {
  test(`Public page loads: ${route}`, async ({ page }) => {
    const pageErrors: string[] = [];

    page.on('pageerror', error => {
      pageErrors.push(error.message);
    });

    const response = await page.goto(route);

    expect(response, `No response received for ${route}`).not.toBeNull();
    expect(response!.status()).toBeLessThan(400);

    const bodyText = (await page.locator('body').innerText()).trim();

    expect(bodyText.length).toBeGreaterThan(10);
    expect(pageErrors).toEqual([]);
  });
}