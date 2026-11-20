import { test } from '@playwright/test';

const routes = ['/login', '/register', '/contact', '/'];

for (const route of routes) {
  test(`Audit forms: ${route}`, async ({ page }) => {
    await page.goto(route);

    const forms = await page.locator('form').evaluateAll(elements =>
      elements.map(form => ({
        fields: Array.from(
          form.querySelectorAll('input, select, textarea')
        ).map((field: any) => ({
          tag: field.tagName.toLowerCase(),
          type: field.type || null,
          name: field.name || null,
          placeholder: field.placeholder || null,
          required: field.required,
          disabled: field.disabled,
          minLength: field.minLength,
          maxLength: field.maxLength,
          pattern: field.pattern || null,
          hasLabel: !!field.labels?.length
        })),
        submitButtons: Array.from(
          form.querySelectorAll('button[type="submit"], input[type="submit"]')
        ).map((button: any) => ({
          text: button.innerText || button.value || '',
          disabled: button.disabled
        }))
      }))
    );

    console.log(`\n===== FORM AUDIT: ${route} =====`);
    console.log(JSON.stringify(forms, null, 2));
  });
}