import { expect, test } from '@playwright/test';
import { list, prepare, signIn } from './people.js';

test('unread messages are summed up, and each point leads to its message', async ({
  page,
  request,
}) => {
  const { person, chat, say } = prepare(request);
  const [priya, omar] = await Promise.all(['Priya Nair', 'Omar Haddad'].map(person));
  const id = await chat(priya, omar);
  const res = await request.put(`/api/conversations/${id}/ai`, {
    data: { isOn: true },
    headers: { Authorization: `Bearer ${omar.token}` },
  });
  expect(res.ok()).toBe(true);
  // More than one page, so the first new message is not loaded when the chat opens.
  for (let n = 1; n <= 70; n += 1) await say(omar, id, `Line ${n}`);

  await page.goto('/login');
  await signIn(page, priya);
  await page.goto(`/chats/${id}`);
  await expect(list(page).getByText('Line 70', { exact: true })).toBeVisible();
  await expect(list(page).getByText('Line 1', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Summarise unread' }).click();
  const dialog = page.getByRole('dialog', { name: 'AI summary of unread messages' });
  await expect(dialog.getByText('Omar Haddad wrote: Line 1', { exact: true })).toBeVisible();
  await expect(dialog.getByText('Omar Haddad wrote: Line 70')).toBeVisible();
  // The AI made up a source for this one.
  await expect(dialog.getByText('This was made up')).toHaveCount(0);

  await dialog
    .getByRole('button', { name: /^Omar Haddad, / })
    .first()
    .click();
  await expect(dialog).toBeHidden();
  await expect(list(page).getByText('Line 1', { exact: true })).toBeInViewport();
  // Now that it is loaded, the offer is where the new messages begin.
  await expect(list(page).getByRole('button', { name: 'Summarise unread' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Summarise unread' })).toHaveCount(1);
});
