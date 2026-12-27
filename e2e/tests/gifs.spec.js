import { expect, test } from '@playwright/test';
import { fakeKlipy } from './klipy.js';
import { composer, list, prepare, signIn } from './people.js';

test('a GIF is found, sent as a reply, and arrives', async ({ page, request, browser }) => {
  const { person, chat } = prepare(request);
  const [priya, omar] = [await person('Priya Nair'), await person('Omar Haddad')];
  const id = await chat(omar, priya, 'We made it');
  const other = await (await browser.newContext()).newPage();
  const blocked = [];
  for (const [one, who] of [
    [page, priya],
    [other, omar],
  ]) {
    one.on('console', (message) => {
      if (message.text().includes('Content Security Policy')) blocked.push(message.text());
    });
    await fakeKlipy(one);
    await one.goto('/login');
    await signIn(one, who);
    await one.goto(`/chats/${id}`);
  }

  await list(page).getByText('We made it').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Reply' }).click();
  await composer(page).fill('For later');
  await page.getByRole('button', { name: 'Emoji and GIFs' }).click();
  await page.getByRole('button', { name: 'GIFs', exact: true }).click();
  await expect(page.getByRole('button', { name: 'popular one' })).toBeVisible();
  await page.getByLabel('Search KLIPY').fill('party');
  await page.getByRole('button', { name: 'party two' }).click();

  await expect(page.getByLabel('Search KLIPY')).toBeHidden();
  await expect(composer(page)).toHaveValue('For later');
  for (const one of [page, other]) {
    const gif = list(one).getByRole('button', { name: 'Stop GIF: party two' });
    await expect(gif).toBeVisible();
    await expect
      .poll(() => gif.locator('img').evaluate((image) => image.naturalWidth))
      .toBeGreaterThan(0);
    await expect(list(one).getByRole('button', { name: /^Reply to/ })).toContainText('We made it');
  }
  await list(other).getByRole('button', { name: 'Stop GIF: party two' }).click();
  await expect(list(other).getByText('Play GIF')).toBeVisible();
  expect(blocked).toEqual([]);
  await other.context().close();
});
