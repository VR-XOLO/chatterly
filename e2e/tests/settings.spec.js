import { expect, test } from '@playwright/test';
import { newPerson, register, signIn } from './people.js';

test('name and theme survive a reload', async ({ page, colorScheme }) => {
  await register(page, newPerson());
  await page.goto('/settings/profile');
  await page.getByLabel('Name', { exact: true }).fill('Priya N.');
  await page.getByLabel('About').fill('At the climbing wall');
  await page.getByRole('button', { name: 'Save profile' }).click();
  await expect(page.getByText('Profile saved')).toBeVisible();

  const other = colorScheme === 'dark' ? 'light' : 'dark';
  await page.goto('/settings/appearance');
  await page.getByRole('radio', { name: other === 'dark' ? 'Dark' : 'Light' }).check();
  await expect(page.locator('html')).toHaveAttribute('data-theme', other);

  await page.goto('/settings/profile');
  await expect(page.locator('html')).toHaveAttribute('data-theme', other);
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Priya N.');
  await expect(page.getByLabel('About')).toHaveValue('At the climbing wall');
});

test('one column on phones, with working Back', async ({ page, isMobile }) => {
  await register(page, newPerson());
  await page.getByRole('link', { name: 'Settings' }).click();
  const list = page.getByRole('heading', { name: 'Settings', exact: true });
  const detail = page.getByRole('heading', { name: 'Password', exact: true });

  await page.getByRole('link', { name: /^Password/ }).click();
  await expect(detail).toBeVisible();
  await expect(list).toBeVisible({ visible: !isMobile });

  await page.goBack();
  await expect(list).toBeVisible();
  await expect(detail).toBeHidden();

  if (isMobile) {
    await page.getByRole('link', { name: /^Password/ }).click();
    await page.getByRole('link', { name: 'Back to settings' }).click();
    await expect(list).toBeVisible();
  }
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
});

test('a new password signs out other browsers, not this one', async ({ page, browser }) => {
  const person = newPerson();
  await register(page, person);
  const elsewhere = await browser.newContext();
  const phone = await elsewhere.newPage();
  await phone.goto('/login');
  await signIn(phone, person);

  await page.goto('/settings/password');
  await page.getByLabel('Current password').fill(person.password);
  await page.getByLabel('New password').fill('an entirely new one');
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByText(/Password changed/)).toBeVisible();

  await phone.reload();
  await expect(phone).toHaveURL('/login');
  await page.reload();
  await expect(page).toHaveURL('/settings/password');
  await elsewhere.close();
});
