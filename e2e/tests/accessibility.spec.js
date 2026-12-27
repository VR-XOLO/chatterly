import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { fakeKlipy } from './klipy.js';
import { composer, list, newPerson, prepare, register, signIn, write } from './people.js';

const RULES = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

/** Scans what is on screen, and checks that nothing sticks out sideways at 320 pixels. */
async function check(page, name, { isResized = true } = {}) {
  // Colours in the middle of a transition would be measured too.
  await page.evaluate(() =>
    Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => {}))),
  );
  const { violations } = await new AxeBuilder({ page }).withTags(RULES).analyze();
  const found = violations.map(({ id, nodes }) => [id, nodes.map((n) => n.html.slice(0, 160))]);
  expect.soft(found, name).toEqual([]);

  if (!isResized) return;
  const size = page.viewportSize();
  await page.setViewportSize({ width: 320, height: size.height });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect.soft(overflow, `${name} at 320 pixels`).toBeLessThanOrEqual(0);
  await page.setViewportSize(size);
}

test('screens for visitors pass the scan', async ({ page }) => {
  for (const path of ['/', '/login', '/register', '/status', '/nowhere']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await check(page, path);
  }
  await page.goto('/register');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText('Enter your name')).toBeVisible();
  await check(page, 'register with errors');
});

test('screens of the app pass the scan', async ({ page, request }) => {
  test.slow();
  page.setDefaultTimeout(8_000);
  const api = prepare(request);
  const [me, omar, lena] = await Promise.all(
    ['Priya Nair', 'Omar Haddad', 'Lena Fischer'].map(api.person),
  );
  const id = await api.chat(me, omar, 'Are we still on for Saturday?');
  await api.say(omar, id, 'Yes, see https://example.com');
  await request.post('/api/conversations/direct', {
    data: { userId: me.id, text: 'Hello', clientId: crypto.randomUUID() },
    headers: { Authorization: `Bearer ${lena.token}` },
  });
  await fakeKlipy(page);
  await page.goto('/login');
  await signIn(page, me);
  await check(page, 'chat list');

  await page.goto(`/chats/${id}`);
  await write(page, 'On my way');
  await expect(list(page).getByText('On my way')).toBeVisible();
  // Messages have a menu once the server has them.
  await expect(list(page).getByText('Sent', { exact: true })).toBeVisible();
  await check(page, 'conversation');

  await list(page).getByText('On my way').click({ button: 'right' });
  await expect(page.getByRole('menu')).toBeVisible();
  // Menus close when the window changes.
  await check(page, 'message menu', { isResized: false });
  await page.getByRole('menuitemradio', { name: 'Heart' }).click();
  const open = (item) => async () => {
    await list(page).getByText('On my way').click({ button: 'right' });
    await page.getByRole('menuitem', { name: item }).click();
  };
  const dialogs = {
    reactions: () =>
      list(page)
        .getByRole('button', { name: /reaction/ })
        .click(),
    'reaction picker': open('More reactions'),
    forward: open('Forward'),
    delete: open('Delete'),
  };
  for (const [name, show] of Object.entries(dialogs)) {
    await show();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByText('Loading emoji')).toHaveCount(0);
    await check(page, name);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
  }

  await page.getByRole('button', { name: 'Emoji and GIFs' }).click();
  await expect(page.getByRole('gridcell').first()).toBeVisible();
  await check(page, 'emoji panel');
  await page.getByRole('button', { name: 'GIFs', exact: true }).click();
  await expect(page.getByRole('button', { name: 'popular one' })).toBeVisible();
  await check(page, 'GIFs');
  await page.getByRole('button', { name: 'popular one' }).click();
  await expect(page.getByRole('button', { name: 'Stop GIF: popular one' })).toBeVisible();
  await check(page, 'a GIF in a message');
  await open('Reply')();
  await check(page, 'reply');
  for (const path of [
    `/chats/${id}/info`,
    '/requests',
    '/settings/profile',
    '/settings/password',
    '/settings/appearance',
    '/settings/sessions',
  ]) {
    await page.goto(path);
    await expect(page.getByRole('heading').first()).toBeVisible();
    await page.waitForLoadState('networkidle');
    await check(page, path);
  }
  await page.goto(`/chats/${id}/info`);
  await page.getByRole('button', { name: 'Turn on AI' }).click();
  await expect(page.getByText('people at Google may read them')).toBeVisible();
  await check(page, 'AI dialog');
  await page.getByRole('dialog').getByRole('button', { name: 'Turn on AI' }).click();
  await expect(page.getByRole('heading', { name: 'AI is on' })).toBeVisible();
  await page.goto(`/chats/${id}`);
  await composer(page).pressSequentially('@');
  await expect(page.getByRole('listbox', { name: 'Mention' })).toBeVisible();
  await check(page, 'mention list');
  await composer(page).fill('@ai **Hello**');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(list(page).locator('strong')).toHaveText('Hello');
  await expect(list(page).getByText('Answering')).toBeHidden();
  await check(page, 'answer in a chat');
  await page.goto('/chats/assistant');
  await Promise.all(Array.from({ length: 21 }, (_, n) => api.say(omar, id, `News ${n}`)));
  await page.goto(`/chats/${id}`);
  await expect(page.getByRole('button', { name: 'Summarise unread' })).toBeVisible();
  await check(page, 'offer of a summary');
  await page.getByRole('button', { name: 'Summarise unread' }).click();
  await expect(page.getByText(/^Made from/)).toBeVisible();
  await check(page, 'summary');
  await page.goto('/chats/assistant');
  await expect(page.getByText('Ask the AI a question')).toBeVisible();
  await check(page, 'assistant');
  const markdown =
    '# Title\n\n- one\n\n> quote\n\n```js\nlet a = 1;\n```\n\n| a | b |\n|---|---|\n| 1 | 2 |';
  await page.getByRole('textbox', { name: 'Question to the AI' }).fill(`\n\n${markdown}`);
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Answer again' })).toBeVisible();
  await check(page, 'assistant answer');
  await page.goto('/chats');
  await page.getByRole('button', { name: 'New chat' }).click();
  await check(page, 'new chat');
});

test('a chat works with only the keyboard', async ({ page, request, isMobile }) => {
  test.skip(isMobile, 'Phones have no Tab key');
  const api = prepare(request);
  const [omar] = await Promise.all([api.person('Omar Haddad'), register(page, newPerson())]);
  const press = (...keys) =>
    keys.reduce((before, key) => before.then(() => page.keyboard.press(key)), Promise.resolve());
  const tabTo = async (target) => {
    for (let i = 0; i < 40; i += 1) {
      if (await target.evaluate((el) => el === document.activeElement)) return;
      await press('Tab');
    }
    throw new Error('Not reached with Tab');
  };

  await page.reload();
  const newChat = page.getByRole('button', { name: 'New chat' });
  await expect(newChat).toBeVisible();
  await press('Tab', 'Enter');
  expect(new URL(page.url()).hash).toBe('#content');
  await tabTo(newChat);
  await press('Enter');
  await page.keyboard.type(omar.username);
  await expect(page.getByRole('dialog').getByText('Omar Haddad')).toBeVisible();
  await press('Escape');
  await expect(newChat).toBeFocused();
});

test('messages can be answered with only the keyboard', async ({ page, request, isMobile }) => {
  test.skip(isMobile, 'Phones have no Tab key');
  const api = prepare(request);
  const [me, omar] = await Promise.all(['Priya Nair', 'Omar Haddad'].map(api.person));
  const id = await api.chat(me, omar, 'Lunch at one?');
  await page.goto('/login');
  await signIn(page, me);
  await page.goto(`/chats/${id}`);
  await expect(composer(page)).toBeFocused();
  const button = list(page).getByRole('button', { name: 'Message actions' });
  for (let i = 0; i < 6; i += 1) {
    await page.keyboard.press('Shift+Tab');
    if (await button.evaluate((el) => el === document.activeElement)) break;
  }
  await expect(button).toBeFocused();
  await expect(button).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menuitemradio', { name: 'Thumbs up' })).toBeFocused();
  await page.keyboard.press('End');
  await expect(page.getByRole('menuitem', { name: 'Delete' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(button).toBeFocused();
  await page.keyboard.press('Enter');
  await page.getByRole('menuitem', { name: 'Reply' }).focus();
  await page.keyboard.press('Enter');
  await expect(composer(page)).toBeFocused();
  await page.keyboard.type('One it is');
  await page.keyboard.press('Enter');
  await expect(list(page).getByText('One it is')).toBeVisible();
});
