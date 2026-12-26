import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { composer, list, prepare, signIn } from './people.js';

test('one person asks with @ai, and everyone sees the same answer grow', async ({
  browser,
  request,
}) => {
  const { person, chat } = prepare(request);
  const [priya, omar, lena] = await Promise.all(
    ['Priya Nair', 'Omar Haddad', 'Lena Fischer'].map(person),
  );
  await Promise.all([chat(priya, omar), chat(priya, lena)]);
  const send = async (method, path, data) => {
    const headers = { Authorization: `Bearer ${priya.token}` };
    const res = await request[method](`/api/conversations/${path}`, { data, headers });
    return (await res.json()).data;
  };
  const { conversation } = await send('post', 'group', {
    ...{ name: 'Trip', memberIds: [omar.id, lena.id], clientId: randomUUID() },
  });
  await send('put', `${conversation.id}/ai`, { isOn: true });
  const start = async (who) => {
    const page = await (await browser.newContext()).newPage();
    await page.goto('/login');
    await signIn(page, who);
    await page.goto(`/chats/${conversation.id}`);
    await expect(composer(page)).toBeVisible();
    return page;
  };
  const [p, o, l] = await Promise.all([priya, omar, lena].map(start));

  await composer(o).pressSequentially('Hey @');
  await o.getByRole('option', { name: /^AI/ }).click();
  await expect(composer(o)).toHaveValue('Hey @ai ');
  const words = Array.from({ length: 150 }, (_, n) => `w${n}`).join(' ');
  await composer(o).fill(`Hey @ai ${words}`);
  await o.getByRole('button', { name: 'Send', exact: true }).click();

  // Halfway, one of them loads the page again.
  await expect(list(l).getByText('Answering')).toBeVisible();
  await expect(list(l).getByText(/You wrote: Hey @ai w0 w1/)).toBeVisible();
  await l.reload();
  await expect(list(l).getByText('Answering')).toBeVisible();
  await expect(list(p).getByRole('button', { name: 'Stop' })).toBeVisible();
  await expect(list(l).getByRole('button', { name: 'Stop' })).toHaveCount(0);

  for (const page of [p, o, l]) {
    await expect(list(page).getByText('Answering')).toHaveCount(0);
    await expect(list(page).getByText(/You wrote: .* w149/)).toHaveCount(1);
    await expect(list(page).getByText(/You wrote: .* w149/)).toBeVisible();
  }
});
