import { expect, test } from '@playwright/test';
import { list, prepare, signIn } from './people.js';

test('AI is turned on knowingly, and both people see it', async ({ browser, request }) => {
  const { person, chat } = prepare(request);
  const [priya, omar] = await Promise.all(['Priya Nair', 'Omar Haddad'].map(person));
  const id = await chat(priya, omar);
  const start = async (who) => {
    const page = await (await browser.newContext()).newPage();
    await page.goto('/login');
    await signIn(page, who);
    await page.goto(`/chats/${id}`);
    return page;
  };
  const [p, o] = await Promise.all([priya, omar].map(start));
  await expect(list(o).getByText('Message 1')).toBeVisible();

  await p.getByRole('link', { name: 'Chat info' }).click();
  await expect(p.getByRole('heading', { name: 'AI is off' })).toBeVisible();
  await p.getByRole('button', { name: 'Turn on AI' }).click();
  const dialog = p.getByRole('dialog', { name: 'Turn on AI in this chat?' });
  await expect(dialog.getByText('Omar Haddad will see that you turned it on.')).toBeVisible();
  await dialog.getByRole('button', { name: 'Turn on AI' }).click();
  await expect(p.getByRole('heading', { name: 'AI is on' })).toBeVisible();

  await expect(o.getByText('AI on', { exact: true })).toBeVisible();
  await expect(list(o).getByText('Priya Nair turned on AI.')).toBeVisible();

  // The other person can turn it off again.
  await o.getByRole('link', { name: 'Chat info' }).click();
  await o.getByRole('button', { name: 'Turn off AI' }).click();
  await expect(p.getByRole('heading', { name: 'AI is off' })).toBeVisible();
  await expect(o.getByText('AI on', { exact: true })).toBeHidden();
});
