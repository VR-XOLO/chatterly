import { expect, test } from '@playwright/test';
import { composer, list, prepare, signIn, write } from './people.js';

/** Two people with an accepted chat, made through the API to save time. */
async function connectPeople(request) {
  const { person, chat, say } = prepare(request);
  const [priya, omar] = [await person('Priya Nair'), await person('Omar Haddad')];
  const id = await chat(priya, omar);
  return { priya, omar, say: (from, text) => say(from, id, text), path: `/chats/${id}` };
}

async function open(page, person, path) {
  await page.goto('/login');
  await signIn(page, person);
  await page.locator(`a[href="${path}"]`).click();
  await expect(composer(page)).toBeVisible();
}

/** The message texts on the screen, from top to bottom. */
const texts = (page, pattern) =>
  list(page).locator('p > span:not(.sr-only)').filter({ hasText: pattern }).allTextContents();

test('two people chat, one goes offline and catches up', async ({ browser, request }) => {
  const { priya, omar, path } = await connectPeople(request);
  const [priyaContext, omarContext] = [await browser.newContext(), await browser.newContext()];
  const [p, o] = [await priyaContext.newPage(), await omarContext.newPage()];
  // Going offline does not end sockets to localhost, so the test also cuts them itself.
  const sockets = [];
  let isCut = false;
  await o.routeWebSocket(/socket\.io/, (socket) => {
    if (isCut) {
      socket.close();
      return;
    }
    socket.connectToServer();
    sockets.push(socket);
  });
  await Promise.all([open(p, priya, path), open(o, omar, path)]);

  await write(p, 'Line 1');
  await expect(list(o).getByText('Line 1')).toBeVisible();
  await write(o, 'Line 2');
  await expect(list(p).getByText('Line 2')).toBeVisible();

  isCut = true;
  sockets.forEach((socket) => socket.close());
  await omarContext.setOffline(true);
  await expect(o.getByText(/^You are offline/)).toBeVisible();
  await write(o, 'Line 5');
  await expect(o.getByText('Not sent')).toBeVisible();
  await write(p, 'Line 3');
  await write(p, 'Line 4');
  await expect(p.getByText('Sending')).toHaveCount(0);
  expect(await texts(o, /^Line/)).toEqual(['Line 1', 'Line 2', 'Line 5']);

  isCut = false;
  await omarContext.setOffline(false);
  const all = [1, 2, 3, 4, 5].map((n) => `Line ${n}`);
  await expect.poll(() => texts(o, /^Line/), { timeout: 15_000 }).toEqual(all);
  await expect.poll(() => texts(p, /^Line/)).toEqual(all);
  await expect(o.getByText(/^You are offline/)).toHaveCount(0);
  await o.reload();
  await expect.poll(() => texts(o, /^Line/)).toEqual(all);
});

test('unread messages are counted until they are read', async ({ page, request }) => {
  const { priya, omar, say, path } = await connectPeople(request);
  await page.goto('/login');
  await signIn(page, omar);
  await expect(page).toHaveTitle('(1) Chats, Chatterly');
  await say(priya, 'Message 2');
  await expect(page).toHaveTitle('(2) Chats, Chatterly');

  await page.locator(`a[href="${path}"]`).click();
  await expect(page.getByText('New messages')).toBeVisible();
  await expect(page).toHaveTitle('Priya Nair, Chatterly');
  await page.reload();
  await expect(list(page).getByText('Message 2')).toBeVisible();
  await expect(page).toHaveTitle('Priya Nair, Chatterly');
  await expect(page.getByText('New messages')).toHaveCount(0);
});

test('a chat with many unread messages opens at the first of them', async ({ page, request }) => {
  const { priya, omar, say, path } = await connectPeople(request);
  for (let n = 2; n <= 32; n += 1) await say(priya, `Message ${n}`);
  await page.goto('/login');
  await signIn(page, omar);
  await page.locator(`a[href="${path}"]`).click();
  await expect(page.getByText('New messages')).toBeInViewport();
  await expect(list(page).getByText('Message 1', { exact: true })).toBeInViewport();
  // The rest is still unread.
  await page.getByRole('button', { name: /new, jump to latest$/ }).click();
  await expect(list(page).getByText('Message 32')).toBeInViewport();
  await expect(page).toHaveTitle('Priya Nair, Chatterly');
});

test('older messages load without the view jumping', async ({ page, request }) => {
  const { priya, omar, say, path } = await connectPeople(request);
  for (let n = 2; n <= 70; n += 1) await say(priya, `Message ${n}`);
  await open(page, priya, path);
  const message = (n) => list(page).getByText(`Message ${n}`, { exact: true });
  await expect(message(70)).toBeInViewport();
  // The list is hidden for a moment while it finds its position.
  await expect(message(70)).toBeVisible();

  // The first page starts at 21. Going to its top loads the rest.
  await list(page).evaluate((element) => element.scrollTo(0, 0));
  await expect(message(20)).toBeAttached();
  await expect(message(21)).toBeInViewport();
  await expect(message(1)).not.toBeInViewport();

  // A new message must not pull the reader away.
  await say(omar, 'Message 71');
  await page.getByRole('button', { name: '1 new, jump to latest' }).click();
  await expect(message(71)).toBeInViewport();
  await expect(page).toHaveTitle('Omar Haddad, Chatterly');
});

test('ticks, typing and presence follow the other person', async ({ browser, request }) => {
  const { priya, omar, path } = await connectPeople(request);
  const [p, o] = [
    await (await browser.newContext()).newPage(),
    await (await browser.newContext()).newPage(),
  ];
  await open(p, priya, path);
  await write(p, 'Are you there?');
  // Each of my messages has its own.
  const receipt = (value) => list(p).getByText(value, { exact: true }).last();
  await expect(receipt('Sent')).toBeVisible();

  // Signed in, but not looking at the chat.
  await o.goto('/login');
  await signIn(o, omar);
  await expect(receipt('Delivered')).toBeVisible();
  await expect(p.locator('#content').getByText('online')).toBeVisible();
  await o.locator(`a[href="${path}"]`).click();
  await expect(receipt('Read')).toBeVisible();

  await composer(o).fill('Yes');
  await expect(p.locator('#content').getByText('Omar Haddad is typing')).toBeVisible();
  await o.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(p.locator('#content').getByText('online')).toBeVisible();

  await p.reload();
  await expect(receipt('Read')).toBeVisible();
  await o.close();
  await expect(p.getByText(/^last seen today at/)).toBeVisible({ timeout: 10_000 });
});
