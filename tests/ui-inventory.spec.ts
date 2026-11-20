import { test } from '@playwright/test';

const pages = [
  '/',
  '/rooms',
  '/login',
  '/register',
  '/contact'
];

for (const route of pages) {
  test(`Inspect UI elements: ${route}`, async ({ page }) => {
    await page.goto(route);

    const inventory = await page.evaluate(() => {
      const describe = (element: Element) => ({
        tag: element.tagName.toLowerCase(),
        text: (element.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80),
        ariaLabel: element.getAttribute('aria-label'),
        type: element.getAttribute('type'),
        placeholder: element.getAttribute('placeholder'),
        href: element.getAttribute('href')
      });

      return {
        headings: Array.from(document.querySelectorAll('h1,h2'))
          .map(e => (e.textContent || '').trim()),
        buttons: Array.from(document.querySelectorAll('button'))
          .map(describe),
        links: Array.from(document.querySelectorAll('a'))
          .map(describe),
        inputs: Array.from(document.querySelectorAll('input,select,textarea'))
          .map(describe)
      };
    });

    console.log(`\n===== UI INVENTORY: ${route} =====`);
    console.log(JSON.stringify(inventory, null, 2));
  });
}