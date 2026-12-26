import { expect, test } from '@playwright/test';
import { newPerson, register } from './people.js';

async function openBrowser(browser, contextOptions) {
  const context = await browser.newContext(contextOptions);
  return context.newPage();
}

test('a request arrives live, is accepted, and signing out elsewhere is instant', async ({
  page,
  browser,
  isMobile,
}) => {
  const [priya, omar] = [newPerson(), newPerson()];
  const omarPage = await openBrowser(browser);
  await Promise.all([register(page, priya), register(omarPage, omar)]);

  await page.getByRole('button', { name: 'New chat' }).click();
  await expect(page.getByLabel('Username or email')).toBeFocused();
  await page.getByLabel('Username or email').fill(omar.username);
  await page.getByRole('option').click();
  await page.getByLabel('First message').fill('Are we still on for tonight?');
  await page.getByRole('button', { name: 'Send request' }).click();
  await expect(page.getByText(/^Request sent/)).toBeVisible();

  // Nothing is reloaded on either side from here on.
  await omarPage.getByRole('link', { name: '1 Requests' }).click();
  await omarPage.getByRole('link', { name: /Are we still on/ }).click();
  await omarPage.getByRole('button', { name: 'Accept' }).click();
  await expect(omarPage).toHaveURL(/\/chats\/\w+$/);
  await expect(page.getByRole('textbox', { name: 'Message to Priya Nair' })).toBeVisible();

  if (isMobile) {
    await page.getByRole('link', { name: 'Back to chats' }).click();
    await expect(page.getByRole('heading', { name: 'Chats' })).toBeVisible();
  }

  // The same person in a third browser.
  const elsewhere = await openBrowser(browser);
  await elsewhere.goto('/login');
  await elsewhere.getByLabel('Email').fill(omar.email);
  await elsewhere.getByLabel('Password', { exact: true }).fill(omar.password);
  await elsewhere.getByRole('button', { name: 'Sign in' }).click();
  await expect(elsewhere.getByRole('heading', { name: 'Chats' })).toBeVisible();
  await elsewhere.goto('/settings/sessions');
  await elsewhere.getByRole('button', { name: 'Sign out on all devices' }).click();
  await expect(omarPage).toHaveURL('/login');
});
