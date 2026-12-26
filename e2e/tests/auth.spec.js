import { expect, test } from '@playwright/test';
import { newPerson, register, signIn, signOut } from './people.js';

test('register, reload, sign out and sign in again', async ({ page }) => {
  const person = newPerson();
  await register(page, person);
  await expect(page).toHaveURL('/chats');

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Chats' })).toBeVisible();

  // Scripts on the page can reach neither token.
  const reachable = await page.evaluate(() => JSON.stringify(localStorage) + document.cookie);
  expect(reachable).not.toMatch(/eyJ|refresh/);

  await signOut(page);
  await page.goto('/chats');
  await expect(page).toHaveURL('/login');

  await signIn(page, person);
});

test('signing out in one tab signs out the other', async ({ page, context }) => {
  const person = newPerson();
  await register(page, person);
  const other = await context.newPage();
  await other.goto('/chats');
  await expect(other.getByRole('heading', { name: 'Chats' })).toBeVisible();

  await signOut(page);
  await expect(other).toHaveURL('/login');
});

test('sign out on all devices ends a session in another browser', async ({ page, browser }) => {
  const person = newPerson();
  await register(page, person);

  const elsewhere = await browser.newContext();
  const phone = await elsewhere.newPage();
  await phone.goto('/login');
  await signIn(phone, person);

  await signOut(page, 'Sign out on all devices');
  await phone.reload();
  await expect(phone).toHaveURL('/login');
  await elsewhere.close();
});
