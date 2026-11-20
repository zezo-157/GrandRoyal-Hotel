import { test, expect } from '@playwright/test';

test('Login rejects invalid email', async ({ page }) => {
  await page.goto('/login');

  const email = page.locator('input[name="email"]');

  await email.fill('invalid-email');

  const validity = await email.evaluate(
    (element: HTMLInputElement) => element.checkValidity()
  );

  expect(validity).toBe(false);
});

test('Register rejects empty required fields', async ({ page }) => {
  await page.goto('/register');

  const result = await page.locator('form').evaluate(
    (form: HTMLFormElement) => ({
      valid: form.checkValidity(),
      requiredFields: Array.from(
        form.querySelectorAll(
          'input[required], select[required], textarea[required]'
        )
      ).map(field => (field as HTMLInputElement).checkValidity())
    })
  );

  expect(result.valid).toBe(false);
  expect(result.requiredFields.length).toBe(7);
  expect(result.requiredFields.every(valid => !valid)).toBe(true);
});

test('Register rejects different passwords', async ({ page }) => {
  await page.goto('/register');

  await page.locator('#registerPassword').fill('Password123!');
  await page.locator('#confirmPassword').fill('Different123!');

  const result = await page.locator('#confirmPassword').evaluate(
    (element: HTMLInputElement) => ({
      valid: element.checkValidity(),
      message: element.validationMessage
    })
  );

  expect(result.valid).toBe(false);
  expect(result.message).toContain('Passwords do not match.');
});

test('Register accepts matching passwords', async ({ page }) => {
  await page.goto('/register');

  await page.locator('#registerPassword').fill('Password123!');
  await page.locator('#confirmPassword').fill('Password123!');

  const valid = await page.locator('#confirmPassword').evaluate(
    (element: HTMLInputElement) => element.checkValidity()
  );

  expect(valid).toBe(true);
});
test('Home booking prevents past check-in dates', async ({ page }) => {
  await page.goto('/');

  const dates = await page.evaluate(() => {
    const today = new Date();
    const format = (date: Date) => {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };

    return {
      today: format(today)
    };
  });

  const checkin = page.locator('#checkin');

  const minimumDate = await checkin.getAttribute('min');

  expect(minimumDate).toBe(dates.today);
});

test('Home booking requires checkout after check-in', async ({ page }) => {
  await page.goto('/');

  const dates = await page.evaluate(() => {
    const checkIn = new Date();
    checkIn.setDate(checkIn.getDate() + 5);

    const checkOut = new Date(checkIn);
    checkOut.setDate(checkOut.getDate() + 1);

    const format = (date: Date) => {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };

    return {
      checkIn: format(checkIn),
      checkOut: format(checkOut)
    };
  });

  const checkin = page.locator('#checkin');
  const checkout = page.locator('#checkout');

  await checkin.fill(dates.checkIn);
  await checkout.fill(dates.checkIn);

  let result = await checkout.evaluate(
    (element: HTMLInputElement) => ({
      valid: element.checkValidity(),
      message: element.validationMessage
    })
  );

  expect(result.valid).toBe(false);
  expect(result.message).toContain('Check-out date must be after the check-in date.');

  await checkout.fill(dates.checkOut);

  result = await checkout.evaluate(
    (element: HTMLInputElement) => ({
      valid: element.checkValidity(),
      message: element.validationMessage
    })
  );

  expect(result.valid).toBe(true);
  expect(result.message).toBe('');
});