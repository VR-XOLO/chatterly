import { expect, test } from '@playwright/test';

test('the app reaches its API and database', async ({ page, colorScheme }) => {
  await page.goto('/');
  await expect(page).toHaveURL('/status');

  const value = (name) => page.locator('dt', { hasText: name }).locator('+ dd');
  await expect(value('API')).toHaveText('Working');
  await expect(value('Database')).toHaveText('Working');

  await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme);
});

test('nothing is wider than the screen', async ({ page }) => {
  await page.goto('/status');
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
});

test('development pages are not in the production build', async ({ page }) => {
  await page.goto('/dev/ui');
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
});
