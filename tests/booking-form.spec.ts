import { test, expect } from '@playwright/test';

test('Home booking redirects unauthenticated visitor to login with booking details', async ({ page }) => {
  await page.goto('/');

  const checkin = page.locator('#checkin');
  const checkout = page.locator('#checkout');
  const guests = page.locator('#guests');

  const dates = await page.evaluate(() => {
    const start = new Date();
    start.setDate(start.getDate() + 5);

    const end = new Date(start);
    end.setDate(end.getDate() + 2);

    const format = (date: Date) => {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };

    return {
      checkin: format(start),
      checkout: format(end)
    };
  });

  await checkin.fill(dates.checkin);
  await checkout.fill(dates.checkout);
  await guests.selectOption('2');

  page.once('dialog', async dialog => {
    expect(dialog.message()).toContain(
      'It will submit to the Node.js API after the API endpoint is connected.'
    );

    await dialog.accept();
  });

  await page.getByRole('button', { name: 'CHECK AVAILABILITY' }).click();

  await expect(page).toHaveURL(/\/login\?returnUrl=/);

  const currentUrl = new URL(page.url());
  const returnUrl = currentUrl.searchParams.get('returnUrl');

  expect(currentUrl.pathname).toBe('/login');
  expect(returnUrl).toContain('/booking?');
  expect(returnUrl).toContain(`checkInDate=${dates.checkin}`);
  expect(returnUrl).toContain(`checkOutDate=${dates.checkout}`);
  expect(returnUrl).toContain('guestsCount=2');
});
