import { readFile } from 'node:fs/promises';
import { crc32, deflateSync } from 'node:zlib';
import { expect, test } from '@playwright/test';
import { list, prepare, signIn } from './people.js';

/** A valid PNG in one colour. */
function png(width, height) {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const [length, sum] = [Buffer.alloc(4), Buffer.alloc(4)];
    length.writeUInt32BE(data.length);
    sum.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, sum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.alloc((width * 3 + 1) * height))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
const pdf = Buffer.from('%PDF-1.4\n%%EOF\n');

test('a photo and a PDF are sent, opened and downloaded', async ({ browser, request }) => {
  const { person, chat } = prepare(request);
  const [priya, omar] = [await person('Priya Nair'), await person('Omar Haddad')];
  const path = `/chats/${await chat(priya, omar)}`;
  const [p, o] = await Promise.all(
    [priya, omar].map(async (who) => {
      const page = await (await browser.newContext()).newPage();
      await page.goto('/login');
      await signIn(page, who);
      await page.locator(`a[href="${path}"]`).click();
      return page;
    }),
  );

  // The first try fails for both, as with a bad connection.
  await p.route(/:4192\/.*upload/, (route) => route.abort());
  await p.getByLabel('Choose files').setInputFiles([
    { name: 'beach.png', mimeType: 'image/png', buffer: png(800, 600) },
    { name: 'Plan.pdf', mimeType: 'application/pdf', buffer: pdf },
  ]);
  await expect(p.getByText('Not uploaded')).toHaveCount(2);
  await p.unroute(/:4192\/.*upload/);
  await p.getByRole('button', { name: 'Retry beach.png' }).click();
  await p.getByRole('button', { name: 'Retry Plan.pdf' }).click();
  await p.getByRole('textbox', { name: /^Message to/ }).fill('For Saturday');

  // The space for a photo is there before the photo is.
  let showPhoto;
  const mayLoad = new Promise((resolve) => (showPhoto = resolve));
  await o.route(/:4192\/chatterly\/images/, async (route) => {
    await mayLoad;
    await route.continue();
  });
  await p.getByRole('button', { name: 'Send', exact: true }).click();
  const photo = list(o).getByRole('button', { name: /beach.png/ });
  await expect(photo).toBeVisible();
  const before = await photo.boundingBox();
  showPhoto();
  await expect
    .poll(() => photo.locator('img').evaluate((img) => img.complete && img.naturalWidth))
    .toBe(800);
  expect(await photo.boundingBox()).toEqual(before);
  expect(before.width / before.height).toBeCloseTo(800 / 600, 1);
  await expect(list(o).getByText('For Saturday')).toBeVisible();

  await photo.click();
  const viewer = o.getByRole('dialog', { name: 'Photo' });
  await expect(viewer.getByRole('img', { name: 'beach.png' })).toBeVisible();
  await o.keyboard.press('Escape');
  await expect(viewer).toHaveCount(0);

  const download = o.waitForEvent('download');
  await list(o).getByRole('button', { name: 'Download Plan.pdf' }).click();
  const saved = await download;
  expect(saved.suggestedFilename()).toBe('Plan.pdf');
  expect(await readFile(await saved.path())).toEqual(pdf);

  await o.getByRole('link', { name: 'Chat info' }).click();
  const panel = o.getByRole('complementary', { name: 'Chat info' });
  await expect(panel.getByRole('button', { name: 'Download Plan.pdf' })).toBeVisible();
  await expect(panel.getByRole('button', { name: /beach.png/ })).toBeVisible();
});

test('a profile photo can be viewed in large by others', async ({ browser, request }) => {
  const { person, chat } = prepare(request);
  const [priya, omar] = [await person('Priya Nair'), await person('Omar Haddad')];
  const id = await chat(priya, omar);
  const open = async (who, path) => {
    const page = await (await browser.newContext()).newPage();
    await page.goto('/login');
    await signIn(page, who);
    await page.goto(path);
    return page;
  };
  const p = await open(priya, '/settings/profile');
  await p
    .getByLabel('Choose a photo')
    .setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: png(600, 600) });
  await p.getByRole('dialog').getByRole('button', { name: 'Save photo' }).click();
  await expect(p.getByRole('button', { name: 'Change photo' })).toBeVisible();

  const o = await open(omar, `/chats/${id}`);
  await o.getByRole('button', { name: 'View the photo of Priya Nair' }).click();
  const photo = o.getByRole('dialog').getByRole('img', { name: 'Photo of Priya Nair' });
  await expect(photo).toBeVisible();
  await expect.poll(() => photo.evaluate((image) => image.naturalWidth)).toBe(512);
  await o.keyboard.press('Escape');
  await expect(photo).toBeHidden();
});
