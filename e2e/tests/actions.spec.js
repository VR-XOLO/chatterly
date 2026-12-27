import { expect, test } from '@playwright/test';
import { composer, list, prepare, signIn, write } from './people.js';

/** Opens the menu the way a mouse does, and picks something. */
async function choose(page, text, item, role = 'menuitem') {
  await list(page).getByText(text, { exact: true }).first().click({ button: 'right' });
  await page.getByRole(role, { name: item, exact: true }).click();
}

test('reply, react, edit, delete and forward are seen live', async ({ browser, request }) => {
  // Many steps on two screens. All suites at the same time can take it past 30 seconds.
  test.slow();
  const { person, chat, say } = prepare(request);
  const [priya, omar] = [await person('Priya Nair'), await person('Omar Haddad')];
  const lena = await person('Lena Fischer');
  const id = await chat(priya, omar, 'The very first message');
  await chat(omar, lena);
  for (let i = 1; i <= 60; i += 1) await say(priya, id, `Line ${i}`);

  const [p, o] = await Promise.all(
    [priya, omar].map(async (who) => {
      const page = await (await browser.newContext()).newPage();
      await page.goto('/login');
      await signIn(page, who);
      await page.locator(`a[href="/chats/${id}"]`).click();
      return page;
    }),
  );
  await write(p, 'Shall we meet at five?');
  await expect(list(o).getByText('Shall we meet at five?')).toBeVisible();

  await choose(o, 'Shall we meet at five?', 'Reply');
  await write(o, 'Six is better');
  const quote = list(p).getByRole('button', { name: /^Reply to You/ });
  await expect(quote).toContainText('Shall we meet at five?');

  await choose(o, 'Shall we meet at five?', 'Heart', 'menuitemradio');
  await expect(list(p).getByRole('button', { name: /1 reaction/ })).toBeVisible();
  await list(p)
    .getByRole('button', { name: /1 reaction/ })
    .click();
  await expect(p.getByRole('dialog', { name: 'Reactions' })).toContainText('Omar Haddad');
  await p.keyboard.press('Escape');

  await list(p).getByText('Shall we meet at five?').first().click({ button: 'right' });
  await p.getByRole('menuitem', { name: 'Edit', exact: true }).click();
  await composer(p).fill('Shall we meet at six?');
  await p.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(list(o).getByText('Edited')).toBeVisible();
  await expect(list(o).getByRole('button', { name: /^Reply to Priya/ })).toContainText('at six?');

  await list(o).getByText('Six is better').click({ button: 'right' });
  await o.getByRole('menuitem', { name: 'Forward' }).click();
  await o.getByRole('checkbox', { name: /Lena Fischer/ }).check();
  await o.getByRole('button', { name: 'Forward', exact: true }).click();
  await expect(o.getByText('Forwarded to Lena Fischer')).toBeVisible();

  await list(p).getByText('Shall we meet at six?').first().click({ button: 'right' });
  await p.getByRole('menuitem', { name: 'Delete' }).click();
  await p.getByRole('button', { name: 'Delete for everyone' }).click();
  await expect(list(o).getByText('This message was deleted')).toBeVisible();
  await expect(list(o).getByRole('button', { name: /^Reply to Priya/ })).toContainText(
    'Deleted message',
  );
  await expect(list(o).getByText('at six?')).toHaveCount(0);

  // A quote of something far up loads the older messages and goes there.
  await p.goto(`/chats/${id}`);
  await expect(list(p).getByText('Line 60', { exact: true })).toBeVisible();
  const { messages } = await o.evaluate(
    async ([chatId, token]) => {
      const headers = { Authorization: `Bearer ${token}` };
      const res = await fetch(`/api/conversations/${chatId}/messages?before=3`, { headers });
      return (await res.json()).data;
    },
    [id, omar.token],
  );
  const res = await request.post(`/api/conversations/${id}/messages`, {
    headers: { Authorization: `Bearer ${omar.token}` },
    data: { text: 'Remember?', clientId: crypto.randomUUID(), replyToId: messages[0].id },
  });
  expect(res.ok()).toBe(true);
  await list(p)
    .getByRole('button', { name: /The very first message/ })
    .click();
  await expect(list(p).locator('p').getByText('The very first message')).toBeInViewport();
});
