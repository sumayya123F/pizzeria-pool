import { expect, test } from '@playwright/test';

// Needs the built site: `npm run build && npm run preview -- --port 4173`, then
// `npx playwright test tests/offline.e2e.ts --project=desktop`
test.use({ baseURL: 'http://localhost:4173', serviceWorkers: 'allow' });

test('the game keeps working with no connection after one visit', async ({ page, context }) => {
  await page.goto('/');
  // wait until the offline copy is saved and the page is controlled by it
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

  await context.setOffline(true);
  await page.reload();

  await expect(page.getByRole('heading', { name: 'Build your pizza' })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'You’re offline' })).toBeVisible();

  // play: tap two toppings and a drink
  await page.locator('[data-ingredient="pepperoni"]').click();
  await page.locator('[data-ingredient="mushrooms"]').click();
  await page.locator('.tools .btn-drinks').click();
  await page.locator('[data-drink="cola"]').click();
  await expect(page.locator('[data-testid="topping-rows"] li')).toHaveCount(2);
  await expect(page.locator('[data-testid="drink-rows"] li')).toHaveCount(1);

  // ordering explains it needs a connection instead of failing
  await page.getByRole('button', { name: 'Review & Order →' }).click();
  await page.getByLabel('Full name *').fill('Test Customer');
  await page.getByLabel('Phone *').fill('555 123 4567');
  await page.getByLabel('Delivery address *').fill('1 Test Street');
  await page.getByRole('button', { name: /Place Order/ }).click();
  await expect(page.getByRole('alert')).toContainText('offline');

  // fonts were saved too
  expect(await page.evaluate(() => document.fonts.check('700 20px Fredoka'))).toBe(true);
});
