import { expect, test } from '@playwright/test';
import { composer, list, prepare, signIn } from './people.js';

test('emoji are found by name, sent and used as a reaction', async ({ page, request }) => {
  const { person, chat } = prepare(request);
  const [priya, omar] = [await person('Priya Nair'), await person('Omar Haddad')];
  const id = await chat(omar, priya, 'We made it');
  const blocked = [];
  page.on('console', (message) => {
    if (message.text().includes('Content Security Policy')) blocked.push(message.text());
  });
  await page.goto('/login');
  await signIn(page, priya);
  await page.goto(`/chats/${id}`);

  const search = page.getByLabel('Search emoji');
  const cake = page.getByRole('gridcell', { name: 'birthday cake' });
  await composer(page).fill('Off we go ');
  // The first try fails, as with a bad connection.
  await page.route('**/emoji/**', (route) => route.abort());
  await page.getByRole('button', { name: 'Emoji', exact: true }).click();
  await expect(page.getByText('The emoji could not be loaded.')).toBeVisible();
  await page.unroute('**/emoji/**');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('gridcell').first()).toBeVisible();

  await search.fill('birthday cake');
  await expect(page.getByRole('gridcell')).toHaveCount(1);
  await search.press('Enter');
  await expect(composer(page)).toHaveValue('Off we go 🎂');
  await search.press('Escape');
  await expect(search).toBeHidden();
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(list(page).getByText('Off we go 🎂')).toBeVisible();

  await list(page).getByText('We made it').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'More reactions' }).click();
  await search.fill('birthday cake');
  await cake.click();
  await expect(list(page).getByRole('button', { name: /1 reaction/ })).toContainText('🎂');
  expect(blocked).toEqual([]);
});
