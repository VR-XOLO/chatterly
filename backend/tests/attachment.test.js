import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStorage } from '../src/config/cloudinary.js';
import { startChatServer } from './chatServer.js';
import { connectTestDatabase, dropTestDatabase } from './helpers.js';

const MB = 1024 * 1024;
let chat;
let files;
let storage;
let priya;
let omar;
let id;

beforeAll(connectTestDatabase);
afterAll(dropTestDatabase);
beforeEach(async () => {
  files = new Map();
  storage = {
    signUpload: (fields, resource) => ({ url: `https://upload.example/${resource}`, fields }),
    inspectMany: vi.fn(
      async (ids) => new Map(ids.filter((x) => files.has(x)).map((x) => [x, files.get(x)])),
    ),
    remove: vi.fn(async () => {}),
    fileUrl: (publicId) => `https://files.example/${publicId}`,
    imageUrls: (publicId) => ({
      url: `${publicId}`,
      viewUrl: `v/${publicId}`,
      thumbUrl: `t/${publicId}`,
    }),
  };
  chat = await startChatServer({ storage });
  [priya, omar] = await Promise.all([chat.register('priya'), chat.register('omar')]);
  id = (await priya.write(omar, 'First')).body.data.conversation.id;
  await omar.send('post', `conversations/${id}/accept`).expect(200);
});
afterEach(() => chat.stop());

const sign = (person, kind, format, bytes = 1000) =>
  person.send('post', 'uploads/signature', { kind, format, bytes });
/** Signs, and puts a file where Cloudinary would. */
async function upload(person, kind, format, file) {
  const { fields } = (await sign(person, kind, format).expect(200)).body.data;
  const size = kind === 'image' ? { format, width: 800, height: 600 } : {};
  files.set(fields.public_id, { bytes: 1000, version: 1, ...size, ...file });
  return fields.public_id;
}
const send = (person, attachments, fields) =>
  person.send('post', `conversations/${id}/messages`, {
    clientId: randomUUID(),
    attachments: attachments.map((a) => (typeof a === 'string' ? { publicId: a, name: 'x' } : a)),
    ...fields,
  });
const shared = async (person, query, chatId = id) =>
  (await person.send('get', `conversations/${chatId}/shared?${query}`)).body.data;
const records = () => mongoose.connection.collection('uploads').countDocuments();

describe('signatures', () => {
  it('fix the format in the name of files, and the rules for images', async () => {
    const file = (await sign(priya, 'file', 'pdf').expect(200)).body.data;
    expect(file.url).toBe('https://upload.example/raw');
    expect(file.fields.public_id).toMatch(new RegExp(`^chatterly/files/${priya.id}/.+\\.pdf$`));
    const image = (await sign(priya, 'image', 'png').expect(200)).body.data;
    expect(image.fields).toMatchObject({
      allowed_formats: 'jpg,png,webp,gif',
      transformation: 'c_limit,h_2560,w_2560',
    });
  });

  it.each([
    ['file', 'html', 1],
    ['file', 'svg', 1],
    ['file', 'exe', 1],
    ['image', 'svg', 1],
    ['image', 'png', 10 * MB + 1],
  ])('are refused for %s %s with %i bytes', async (kind, format, bytes) => {
    await sign(priya, kind, format, bytes).expect(400);
  });

  it('point to the right Cloudinary address', () => {
    const real = createStorage({
      CLOUDINARY_CLOUD_NAME: 'demo',
      CLOUDINARY_API_KEY: '1',
      CLOUDINARY_API_SECRET: 'secret',
    });
    expect(real.signUpload({ public_id: 'a.pdf' }, 'raw').url).toMatch(/demo\/raw\/upload$/);
    expect(real.fileUrl('a.pdf', 5)).toMatch(/raw\/upload\/v5\/a\.pdf/);
    expect(real.imageUrls('a', { version: 5, format: 'gif' }).thumbUrl).toMatch(/f_gif/);
    expect(real.imageUrls('a', { version: 5, format: 'jpg' }).thumbUrl).toMatch(/w_720/);
  });
});

describe('sending', () => {
  it('delivers photos and files in order, with or without text', async () => {
    const o = await chat.connect(omar.token);
    const [photo, pdf] = [await upload(priya, 'image', 'png'), await upload(priya, 'file', 'pdf')];
    const res = await send(priya, [
      { publicId: pdf, name: 'Plan.pdf' },
      { publicId: photo, name: 'beach.PNG' },
    ]).expect(201);
    const { attachments } = res.body.data.message;
    expect(attachments).toEqual([
      { kind: 'file', name: 'Plan.pdf', bytes: 1000, format: 'pdf', url: expect.any(String) },
      expect.objectContaining({ kind: 'image', name: 'beach.PNG', width: 800, height: 600 }),
    ]);
    await expect
      .poll(() => o.events.find(([name]) => name === 'message:new')?.[1].message.attachments)
      .toEqual(attachments);
    expect((await omar.list())[0].lastMessage).toMatchObject({
      text: '',
      attachments: [
        { kind: 'file', name: 'Plan.pdf' },
        { kind: 'image', name: 'beach.PNG' },
      ],
    });
    // One request per type, however many files.
    expect(storage.inspectMany).toHaveBeenCalledTimes(2);
    expect(await records()).toBe(0);
  });

  it('needs text or a file, and no more than 10', async () => {
    await send(priya, []).expect(400);
    await send(priya, [], { text: '  ' }).expect(400);
    await send(
      priya,
      Array.from({ length: 11 }, (_, i) => `f${i}`),
    ).expect(400);
    const photo = await upload(priya, 'image', 'png');
    await send(priya, [photo, photo]).expect(400);
  });

  it('refuses files that are missing, from someone else, or not meant for messages', async () => {
    const refused = async (publicId) =>
      expect((await send(priya, [publicId]).expect(400)).body.error.code).toBe('UPLOAD_NOT_FOUND');
    await refused((await sign(priya, 'file', 'pdf')).body.data.fields.public_id);
    await refused(`chatterly/files/${priya.id}/never-signed.pdf`);
    await refused(await upload(omar, 'file', 'pdf'));
    await refused(await upload(priya, 'avatar', 'png'));
  });

  it('refuses and deletes a file that is larger than was said', async () => {
    const big = await upload(priya, 'file', 'zip', { bytes: 10 * MB + 1 });
    const res = await send(priya, [big]).expect(400);
    expect(res.body.error.code).toBe('UPLOAD_REJECTED');
    expect(storage.remove).toHaveBeenCalledWith(big, 'raw');
    expect(await records()).toBe(0);
  });

  it('uses each file once, but accepts a repeated request', async () => {
    const pdf = await upload(priya, 'file', 'pdf');
    const clientId = randomUUID();
    const results = await Promise.all([
      send(priya, [pdf], { clientId }),
      send(priya, [pdf], { clientId }),
    ]);
    expect(results.map((r) => r.status)).toEqual([201, 201]);
    expect(results[0].body.data.message.id).toBe(results[1].body.data.message.id);
    await send(priya, [pdf]).expect(400);
  });

  it('keeps the upload when the message is refused', async () => {
    const pdf = await upload(omar, 'file', 'pdf');
    const sam = await chat.register('sam');
    const other = (await omar.write(sam)).body.data.conversation.id;
    const body = { clientId: randomUUID(), attachments: [{ publicId: pdf, name: 'a.pdf' }] };
    await omar.send('post', `conversations/${other}/messages`, body).expect(409);
    await send(omar, [pdf]).expect(201);
  });

  it('gives files a name that matches what they are', async () => {
    const names = ['photo.jpg.exe', 'no-ending', 'a/b\u202E.pdf', 'Fine.PDF'];
    const ids = [];
    for (const name of names) ids.push({ publicId: await upload(priya, 'file', 'pdf'), name });
    const { attachments } = (await send(priya, ids).expect(201)).body.data.message;
    expect(attachments.map((a) => a.name)).toEqual([
      'photo.jpg.exe.pdf',
      'no-ending.pdf',
      'a b .pdf',
      'Fine.PDF',
    ]);
  });
});

describe('shared media', () => {
  it('lists photos and files apart, newest first, in pages', async () => {
    for (let i = 0; i < 31; i += 1) {
      const publicId = await upload(priya, 'image', 'png');
      await send(priya, [{ publicId, name: `${i}.png` }]).expect(201);
    }
    await send(priya, [
      { publicId: await upload(priya, 'file', 'pdf'), name: 'a.pdf' },
      { publicId: await upload(priya, 'image', 'png'), name: 'last.png' },
    ]).expect(201);
    const first = await shared(omar, 'kind=image');
    expect(first.items).toHaveLength(30);
    expect(first.items[0]).toMatchObject({ name: 'last.png', senderId: priya.id });
    const rest = await shared(omar, `kind=image&before=${first.nextBefore}`);
    expect(rest.items.map((item) => item.name)).toEqual(['1.png', '0.png']);
    expect(rest.nextBefore).toBeNull();
    expect((await shared(omar, 'kind=file')).items.map((item) => item.name)).toEqual(['a.pdf']);
  });

  it('is closed to outsiders, and hides what came before joining a group', async () => {
    const sam = await chat.register('sam');
    expect(await shared(sam, 'kind=file')).toBeUndefined();
    const request = (await sam.write(priya)).body.data.conversation.id;
    await priya.send('post', `conversations/${request}/accept`);
    const body = { name: 'Trip', memberIds: [omar.id], clientId: randomUUID() };
    const group = (await priya.send('post', 'conversations/group', body)).body.data.conversation.id;
    const sendTo = async (name) => {
      const attachments = [{ publicId: await upload(priya, 'file', 'pdf'), name }];
      const message = { clientId: randomUUID(), attachments };
      await priya.send('post', `conversations/${group}/messages`, message).expect(201);
    };
    await sendTo('before.pdf');
    await priya.send('post', `conversations/${group}/members`, { userIds: [sam.id] }).expect(200);
    await sendTo('after.pdf');
    const names = async (person) =>
      (await shared(person, 'kind=file', group)).items.map((item) => item.name);
    expect(await names(sam)).toEqual(['after.pdf']);
    expect(await names(omar)).toEqual(['after.pdf', 'before.pdf']);
  });
});

describe('abandoned uploads', () => {
  const DAY = 24 * 60 * 60_000;
  const cleanUp = (now) => chat.app.locals.removeAbandonedUploads(now);

  it('are deleted after a day, and sent ones are kept', async () => {
    const [sent, left] = [await upload(priya, 'image', 'png'), await upload(priya, 'file', 'pdf')];
    await send(priya, [sent]).expect(201);
    expect(await cleanUp(Date.now() + DAY - 60_000)).toBe(0);
    expect(await cleanUp(Date.now() + DAY + 60_000)).toBe(1);
    expect(storage.remove.mock.calls).toEqual([[left, 'raw']]);
    await send(priya, [left]).expect(400);
    expect(await records()).toBe(0);
  });

  it('are tried again when deleting fails, and can no longer be sent', async () => {
    const left = await upload(priya, 'file', 'pdf');
    storage.remove.mockRejectedValueOnce(new Error('down'));
    expect(await cleanUp(Date.now() + DAY + 60_000)).toBe(0);
    await send(priya, [left]).expect(400);
    expect(await cleanUp(Date.now() + DAY + 60_000)).toBe(1);
  });
});
