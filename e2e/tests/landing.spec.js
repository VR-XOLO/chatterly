import { expect, test } from '@playwright/test';
import { newPerson } from './people.js';

test('from the landing page to a new account', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('Chatterly, a chat app for the browser');
  // Nothing sticks out sideways.
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);

  await page.getByRole('link', { name: 'Create account' }).first().click();
  const person = newPerson();
  await page.getByLabel('Name', { exact: true }).fill('Lena Fischer');
  await page.getByLabel('Username').fill(person.username);
  await page.getByLabel('Email').fill(person.email);
  await page.getByLabel('Password', { exact: true }).fill(person.password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Chats' })).toBeVisible();

  // Signed-in people skip the landing page.
  await page.goto('/');
  await expect(page).toHaveURL('/chats');
});

test('both screens of the demo work, without the server', async ({ page }) => {
  const requests = [];
  page.on('request', (request) => {
    if (/\/(api|socket\.io)\//.test(request.url())) requests.push(request.url());
  });
  await page.goto('/');
  const priya = page.getByRole('region', { name: "Priya's screen", exact: true });
  const omar = page.getByRole('region', { name: "Omar's screen", exact: true });

  await priya.getByRole('textbox').fill('Platform 4');
  await expect(omar.getByText('Priya is typing')).toBeVisible();
  await priya.getByRole('button', { name: 'Send' }).click();
  const arrived = omar.getByText('Platform 4', { exact: true });
  await omar.scrollIntoViewIfNeeded();
  // The list has moved to its end by itself.
  await expect(arrived).toBeInViewport();

  // Straight from the text field, where the focus still is.
  await arrived.click({ button: 'right' });
  await page.getByRole('menuitemradio', { name: 'Heart' }).click();
  await expect(priya.getByText('❤️')).toBeVisible();
  expect(requests).toEqual([]);
});

test('link previews and icons exist', async ({ page, request }) => {
  await page.goto('/');
  const image = await page.locator('meta[property="og:image"]').getAttribute('content');
  expect(image).toMatch(/^https?:\/\//);
  const icons = await page
    .locator('link[rel="icon"], link[rel="apple-touch-icon"]')
    .evaluateAll((links) => links.map((link) => link.getAttribute('href')));
  for (const path of [new URL(image).pathname, ...icons]) {
    const response = await request.get(path);
    expect(response.headers()['content-type']).toMatch(/^image\//);
  }
});
