import { test, expect } from '@playwright/test';

const authSession = (role: string) => ({
  data: {
    accessToken: 'playwright-test-token',
    expiresIn: 3600,
    user: {
      guestId: 'guest-001',
      fullName: 'Playwright Test User',
      email: 'test@example.com',
      phone: '01000000000',
      nationalityId: 'EG',
      roles: [role]
    }
  }
});

test('Guest can access the booking page', async ({ page }) => {
  let refreshCalls = 0;

  await page.route('**/auth/refresh', async route => {
    refreshCalls++;
    await route.fulfill({
      status: 200,
      json: authSession('Guest')
    });
  });

  await page.goto('/booking');

  await expect(page).toHaveURL(/\/booking$/);
  expect(refreshCalls).toBe(1);
});

test('Admin cannot access the guest booking page', async ({ page }) => {
  let refreshCalls = 0;

  await page.route('**/auth/refresh', async route => {
    refreshCalls++;
    await route.fulfill({
      status: 200,
      json: authSession('Admin')
    });
  });

  await page.goto('/booking');

  await expect(page).toHaveURL(/\/$/);
  expect(refreshCalls).toBe(1);
});

test('Receptionist cannot access the guest booking page', async ({ page }) => {
  let refreshCalls = 0;

  await page.route('**/auth/refresh', async route => {
    refreshCalls++;
    await route.fulfill({
      status: 200,
      json: authSession('Receptionist')
    });
  });

  await page.goto('/booking');

  await expect(page).toHaveURL(/\/$/);
  expect(refreshCalls).toBe(1);
});

test('Unauthenticated visitor is redirected to login with returnUrl', async ({ page }) => {
  let refreshCalls = 0;

  await page.route('**/auth/refresh', async route => {
    refreshCalls++;
    await route.fulfill({
      status: 401,
      json: {
        statusCode: 401,
        code: 'UNAUTHENTICATED',
        message: 'No active session'
      }
    });
  });

  await page.goto('/booking');

  await expect(page).toHaveURL(/\/login\?returnUrl=%2Fbooking$/);
  expect(refreshCalls).toBe(1);
});
