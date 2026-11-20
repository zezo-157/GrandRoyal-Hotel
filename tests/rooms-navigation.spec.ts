import { test, expect } from '@playwright/test';

test('Room details links navigate to the correct pages', async ({ page }) => {
  await page.goto('/rooms');

  const expectedRoutes = [
    '/room-details',
    '/executive-details',
    '/presidential-details'
  ];

  const detailsLinks = page.locator('a.room-details-link');

  await expect(detailsLinks).toHaveCount(3);

  for (let i = 0; i < expectedRoutes.length; i++) {
    await page.goto('/rooms');

    await detailsLinks.nth(i).click();

    await expect(page).toHaveURL(
      new RegExp(`${expectedRoutes[i]}$`)
    );

    await expect(page.locator('body')).not.toBeEmpty();
  }
});

test('Book Your Stay redirects unauthenticated users to login', async ({ page }) => {
  await page.goto('/rooms');

  await page.getByRole('link', { name: 'BOOK YOUR STAY' }).first().click();

  await expect(page).toHaveURL(/\/login\?returnUrl=%2Fbooking$/);
});