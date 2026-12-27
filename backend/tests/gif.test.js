import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { startChatServer } from './chatServer.js';
import { connectTestDatabase, createTestApp, dropTestDatabase } from './helpers.js';

const gif = {
  name: 'Waving lizard',
  url: 'https://static.klipy.com/ii/2fd1/f2/92/EF3W.webp',
  thumbUrl: 'https://static2.klipy.com/ii/2fd1/f2/92/EF3W.jpg',
  width: 374,
  height: 352,
};
let chat;
let storage;
let priya;
let omar;
let id;

beforeAll(connectTestDatabase);
afterAll(dropTestDatabase);
beforeEach(async () => {
  storage = { remove: vi.fn(async () => {}), inspectMany: vi.fn(async () => new Map()) };
  chat = await startChatServer({ storage });
  [priya, omar] = await Promise.all([chat.register('priya'), chat.register('omar')]);
  id = (await priya.write(omar, 'First')).body.data.conversation.id;
  await omar.send('post', `conversations/${id}/accept`).expect(200);
});
afterEach(() => chat.stop());

const send = (person, fields) =>
  person.send('post', `conversations/${id}/messages`, { clientId: randomUUID(), gif, ...fields });
const history = async (person) =>
  (await person.send('get', `conversations/${id}/messages`)).body.data.messages;

describe('the key', () => {
  it('goes to people with an account, and is null when GIFs are off', async () => {
    const off = (await priya.send('get', 'gifs/key').expect(200)).body.data;
    expect(off).toEqual({ key: null });

    const app = createTestApp({ KLIPY_API_KEY: 'klipy' });
    await request(app).get('/api/gifs/key').expect(401);
    const res = await request(app)
      .get('/api/gifs/key')
      .set('Authorization', `Bearer ${priya.token}`)
      .expect(200);
    expect(res.body.data).toEqual({ key: 'klipy' });
  });
});

describe('sending a GIF', () => {
  it('stores where it is, and shows it in the chat list and in replies', async () => {
    const { message } = (await send(priya).expect(201)).body.data;
    expect(message).toMatchObject({ text: '', attachments: [{ kind: 'gif', ...gif }] });
    expect((await history(omar)).at(-1).attachments).toEqual(message.attachments);
    const names = [{ kind: 'gif', name: gif.name }];
    expect((await omar.list())[0].lastMessage.attachments).toEqual(names);
    const reply = await send(omar, { gif: undefined, text: 'Ha', replyToId: message.id });
    expect(reply.body.data.message.replyTo.attachments).toEqual(names);
    expect(storage.inspectMany).not.toHaveBeenCalled();
  });

  it.each([
    'https://evil.example/a.webp',
    'https://static.klipy.com.evil.example/a.webp',
    'https://evil.example/https://static.klipy.com/a.webp',
    'https://static.klipy.com@evil.example/a.webp',
    'http://static.klipy.com/a.webp',
    'https://api.klipy.com/a.webp',
    'https://static3.klipy.com/a.webp',
    'javascript:alert(1)',
  ])('refuses %s, for the GIF and for its still picture', async (address) => {
    await send(priya, { gif: { ...gif, url: address } }).expect(400);
    await send(priya, { gif: { ...gif, thumbUrl: address } }).expect(400);
  });

  it('refuses a GIF without a size, or together with files', async () => {
    await send(priya, { gif: { ...gif, width: 0 } }).expect(400);
    await send(priya, { attachments: [{ publicId: 'x', name: 'x' }] }).expect(400);
  });

  it('can be forwarded and deleted, and never touches our file storage', async () => {
    const { message } = (await send(priya).expect(201)).body.data;
    await priya
      .send('post', `messages/${message.id}/forward`, {
        targets: [{ conversationId: id, clientId: randomUUID() }],
      })
      .expect(201);
    expect((await history(omar)).at(-1)).toMatchObject({
      isForwarded: true,
      attachments: [{ kind: 'gif', ...gif }],
    });
    await priya.send('delete', `messages/${message.id}?for=everyone`).expect(200);
    const erased = (await history(omar)).find((one) => one.id === message.id);
    expect(erased.attachments).toEqual([]);
    expect(storage.remove).not.toHaveBeenCalled();
  });
});
