import { expect, test } from '@playwright/test';
import { composer, list, prepare, signIn, write } from './people.js';

test('three people run a group, and a removed member loses access', async ({
  browser,
  request,
}) => {
  const { person, chat, say } = prepare(request);
  const [priya, omar, lena] = await Promise.all(
    ['Priya Nair', 'Omar Haddad', 'Lena Fischer'].map(person),
  );
  await Promise.all([chat(priya, omar), chat(priya, lena)]);
  const start = async (who) => {
    const page = await (await browser.newContext()).newPage();
    await page.goto('/login');
    await signIn(page, who);
    return page;
  };
  const [p, o, l] = await Promise.all([priya, omar, lena].map(start));

  await p.getByRole('button', { name: 'New chat' }).click();
  await p.getByRole('button', { name: 'New group' }).click();
  await p.getByRole('checkbox', { name: /Omar Haddad/ }).check();
  await p.getByRole('checkbox', { name: /Lena Fischer/ }).check();
  await p.getByRole('button', { name: 'Next' }).click();
  await p.getByLabel('Group name').fill('Trip to Lisbon');
  await p.getByRole('button', { name: 'Create group' }).click();
  await expect(list(p).getByText('You created the group "Trip to Lisbon"')).toBeVisible();
  const path = new URL(p.url()).pathname;

  // It appears for the others without a reload.
  await Promise.all([o, l].map((page) => page.locator(`a[href="${path}"]`).click()));
  await write(p, 'Who books the flights?');
  await expect(list(o).getByText('Who books the flights?')).toBeVisible();
  await write(o, 'I can do that');
  await expect(list(l).getByText('Omar Haddad', { exact: true })).toBeVisible();
  await expect(list(p).getByText('Read', { exact: true })).toBeVisible();

  await list(p)
    .getByRole('button', { name: /message info/ })
    .click();
  const readBy = p.getByRole('dialog').getByRole('listitem');
  await expect(readBy).toHaveCount(2);
  await p.getByRole('button', { name: 'Close' }).click();

  await p.getByRole('link', { name: 'Group info' }).click();
  await p.getByRole('button', { name: 'Manage Omar Haddad' }).click();
  await p.getByRole('menuitem', { name: 'Remove from group' }).click();
  await p.getByRole('button', { name: 'Remove from group' }).click();
  await expect(p.getByRole('heading', { name: '2 members' })).toBeVisible();

  await expect(o.getByText('You are no longer in Trip to Lisbon')).toBeVisible();
  await expect(o.getByRole('heading', { name: 'Chat not found' })).toBeVisible();
  await expect(composer(o)).toHaveCount(0);
  await expect(list(l).getByText('Priya Nair removed Omar Haddad')).toBeVisible();

  await say(lena, path.split('/').at(-1), 'Then I will book');
  await p.getByRole('link', { name: 'Close' }).click();
  await expect(list(p).getByText('Then I will book')).toBeVisible();
  await o.goto(path);
  await expect(o.getByRole('heading', { name: 'Chat not found' })).toBeVisible();
  await expect(o.getByText('Then I will book')).toHaveCount(0);

  // The last admin leaves, and Lena takes over.
  await p.getByRole('link', { name: 'Group info' }).click();
  await p.getByRole('button', { name: 'Leave group' }).click();
  await p.getByRole('dialog').getByRole('button', { name: 'Leave group' }).click();
  await expect(p.locator(`a[href="${path}"]`)).toHaveCount(0);
  await expect(list(l).getByText('You are now an admin')).toBeVisible();
});
