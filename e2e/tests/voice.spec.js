import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { list, prepare, signIn } from './people.js';

// Chrome makes up a microphone that beeps.
test.use({
  permissions: ['microphone'],
  launchOptions: {
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  },
});

test('a voice message is recorded, sent, and played by the other person', async ({
  page,
  request,
  browser,
}) => {
  const { person, chat } = prepare(request);
  const [priya, omar] = [await person('Priya Nair'), await person('Omar Haddad')];
  const id = await chat(omar, priya);
  const other = await (await browser.newContext()).newPage();
  const blocked = [];
  for (const [one, who] of [
    [page, priya],
    [other, omar],
  ]) {
    one.on('console', (message) => {
      if (message.text().includes('Content Security Policy')) blocked.push(message.text());
    });
    await one.goto('/login');
    await signIn(one, who);
    await one.goto(`/chats/${id}`);
  }

  const scan = async () =>
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await expect(page.getByRole('button', { name: 'Send', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Record a voice message' }).click();
  await expect(page.getByRole('group', { name: 'Recording a voice message' })).toContainText(
    '0:03',
  );
  await scan();
  await page.getByRole('button', { name: 'Stop recording' }).click();
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  // At least 3 seconds. The scan above took part of the recording too.
  await expect(
    list(page).getByRole('button', { name: /^Play voice message, 0:(0[3-9]|[1-5])/ }),
  ).toBeVisible();

  await scan();

  const message = list(other);
  const position = message.getByRole('slider', { name: 'Position' });
  // Ten steps of 0.1 seconds. Only a file that loads in parts can jump.
  await position.focus();
  const end = Number(await position.getAttribute('max'));
  for (let i = 0; i < 10; i += 1) await position.press('ArrowRight');
  await expect(position).toHaveAttribute('aria-valuetext', /^0:01 of/);
  await message.getByRole('button', { name: /^Play voice message/ }).click();
  await expect(message.getByRole('button', { name: /^Pause voice message/ })).toBeVisible();
  await expect(position).toHaveAttribute('aria-valuetext', /^0:02 of/);
  // It plays to its end and is ready to start again.
  await expect(position).toHaveAttribute('aria-valuetext', /^0:00 of/, {
    timeout: 5000 + end * 1000,
  });
  await expect(message.getByRole('button', { name: /^Play voice message/ })).toBeVisible();
  await expect(message.getByText('could not be played')).toHaveCount(0);
  expect(blocked).toEqual([]);
  await other.context().close();
});
