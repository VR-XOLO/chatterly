import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { startChatServer } from './chatServer.js';
import { connectTestDatabase, createTestApp, dropTestDatabase } from './helpers.js';

let chat;
let priya;
let omar;
let sam;

beforeAll(connectTestDatabase);
afterAll(dropTestDatabase);
beforeEach(async () => {
  chat = await startChatServer();
  [priya, omar, sam] = await Promise.all(['priya', 'omar', 'sam'].map(chat.register));
});
afterEach(() => chat.stop());

const connectPeople = async (a, b) => {
  const { conversation } = (await a.write(b)).body.data;
  await b.send('post', `conversations/${conversation.id}/accept`).expect(200);
  return conversation.id;
};

const PUBLIC = [
  'get /api/health',
  'post /api/auth/register',
  'post /api/auth/login',
  'post /api/auth/refresh',
  'post /api/auth/logout',
  'get /api/auth/username-available',
];
/** Every route that needs an account, with a body that passes validation. */
const id = 'a'.repeat(24);
const own = [
  ['post', 'auth/logout-all'],
  ['get', 'users/me'],
  ['get', 'users/search?q=omar'],
  ['patch', 'users/me'],
  ['put', 'users/me/avatar'],
  ['delete', 'users/me/avatar'],
  ['post', 'users/me/password'],
  ['post', 'uploads/signature'],
  ['get', 'ai'],
  ['get', 'gifs/key'],
  ['get', 'assistant'],
  ['delete', 'assistant'],
  ['post', 'assistant/questions'],
  ['post', 'assistant/regenerate'],
  ['post', 'assistant/stop'],
  ['get', 'conversations'],
  ['get', `conversations/direct/${id}`],
  ['post', 'conversations/direct'],
  ['get', 'conversations/contacts'],
  ['post', 'conversations/group'],
];
const send = () => ({ text: 'Hi', clientId: randomUUID() });
/** Every route about one chat or message. Both ids are filled in below. */
const inChat = [
  ['get', 'conversations/CHAT'],
  ['get', 'conversations/CHAT/messages'],
  ['get', 'conversations/CHAT/shared?kind=image'],
  ['post', 'conversations/CHAT/messages', send()],
  ['post', 'conversations/CHAT/read', { seq: 1 }],
  ['post', 'conversations/CHAT/accept'],
  ['post', 'conversations/CHAT/decline'],
  ['patch', 'conversations/CHAT', { name: 'Mine' }],
  ['put', 'conversations/CHAT/avatar', { publicId: 'x' }],
  ['delete', 'conversations/CHAT/avatar'],
  ['put', 'conversations/CHAT/ai', { isOn: false }],
  ['post', 'conversations/CHAT/ai/stop', { replyId: randomUUID() }],
  ['post', 'conversations/CHAT/summary', { after: 0, upTo: 1 }],
  ['get', 'conversations/CHAT/members'],
  ['post', 'conversations/CHAT/members', { userIds: [id] }],
  ['patch', `conversations/CHAT/members/${id}`, { role: 'admin' }],
  ['delete', `conversations/CHAT/members/${id}`],
  ['post', 'conversations/CHAT/leave'],
  ['get', 'messages/MESSAGE/receipts'],
  ['patch', 'messages/MESSAGE', { text: 'Changed' }],
  ['delete', 'messages/MESSAGE?for=everyone'],
  ['put', 'messages/MESSAGE/reaction', { emoji: '👍' }],
  ['delete', 'messages/MESSAGE/reaction'],
  [
    'post',
    'messages/MESSAGE/forward',
    { targets: [{ conversationId: id, clientId: randomUUID() }] },
  ],
];

describe('permissions', () => {
  it('covers every route in the lists of this file', () => {
    const modules = new URL('../src/modules/', import.meta.url);
    const files = readdirSync(modules, { recursive: true }).filter((f) => f.endsWith('.routes.js'));
    const routes = files.flatMap((file) =>
      readFileSync(new URL(file.replaceAll('\\', '/'), modules), 'utf8').match(
        /router\.(get|post|put|patch|delete)\(/g,
      ),
    );
    expect(routes).toHaveLength(PUBLIC.length + own.length + inChat.length);
  });

  it('asks for a valid token everywhere', async () => {
    for (const [method, path] of [...own, ...inChat]) {
      const url = `/api/${path.replace(/CHAT|MESSAGE/, id)}`;
      for (const token of ['', 'Bearer nonsense']) {
        const res = await request(chat.server)[method](url).set('Authorization', token);
        expect([url, res.status]).toEqual([url, 401]);
      }
    }
  });

  it('acts towards outsiders as if the chat did not exist', async () => {
    const chatId = await connectPeople(priya, omar);
    const { body } = await priya.send('get', `conversations/${chatId}/messages`);
    const messageId = body.data.messages[0].id;
    for (const [method, path, content] of inChat) {
      const url = path.replace('CHAT', chatId).replace('MESSAGE', messageId);
      const res = await sam.send(method, url, content);
      // Photos are checked before the chat, and uploads are off in this test.
      expect([method, url, res.status]).toEqual([
        method,
        url,
        method === 'put' && url.endsWith('avatar') ? 503 : 404,
      ]);
      expect(JSON.stringify(res.body)).not.toMatch(/Hello|priya|omar/);
    }
    const after = await priya.send('get', `conversations/${chatId}/messages`);
    expect(after.body.data.messages).toEqual(body.data.messages);
  });

  it('shows nothing of a group to someone who was removed', async () => {
    await connectPeople(priya, omar);
    const { body } = await priya.send('post', 'conversations/group', {
      name: 'Trip',
      memberIds: [omar.id],
      clientId: randomUUID(),
    });
    const groupId = body.data.conversation.id;
    const clientId = randomUUID();
    await omar.say(groupId, 'Mine', clientId).expect(201);
    await priya.send('delete', `conversations/${groupId}/members/${omar.id}`).expect(200);
    await priya.say(groupId, 'Secret').expect(201);

    // Repeating an old send must not answer with the chat it went to.
    const res = await omar.write(sam, 'Hi', clientId);
    expect(res.status).toBe(409);
    expect(JSON.stringify(res.body)).not.toMatch(/Secret|Trip/);
  });
});

describe('live connections', () => {
  it('refuse a token whose session has ended', async () => {
    await chat.connect(priya.token);
    await priya.send('post', 'auth/logout-all').expect(200);
    await expect(chat.connect(priya.token)).rejects.toThrow('UNAUTHENTICATED');
  });

  it('close when a stolen refresh token is noticed', async () => {
    const login = await request(chat.server)
      .post('/api/auth/login')
      .send({ email: 'omar@example.com', password: 'long enough' });
    const cookie = login.headers['set-cookie'][0].split(';')[0];
    const { socket } = await chat.connect(login.body.data.accessToken);
    const refresh = () => request(chat.server).post('/api/auth/refresh').set('Cookie', cookie);
    await refresh().expect(200);
    const { Session } = await import('../src/modules/auth/models/session.model.js');
    await Session.updateMany({ rotatedAt: { $ne: null } }, { rotatedAt: new Date(0) });
    await refresh().expect(401);
    await wait(100);
    expect(socket.connected).toBe(false);
  });
});

describe('requests', () => {
  it('that cannot be read are the fault of the sender', async () => {
    const res = await priya.send('get', 'conversations/%E0%A4%A');
    const charset = await request(chat.server)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json; charset=nonsense')
      .send('{}');
    expect([res.status, charset.status]).toEqual([400, 415]);
  });

  it('get answers that browsers do not keep', async () => {
    const res = await priya.send('get', 'conversations');
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('are counted per person, whatever address they come from', async () => {
    const app = createTestApp({ TRUST_PROXY_HOPS: 1 });
    const search = (n) =>
      request(app)
        .get('/api/users/search?q=omar')
        .set('Authorization', `Bearer ${priya.token}`)
        .set('X-Forwarded-For', `10.0.0.${n}`);
    for (let n = 0; n < 60; n += 1) await search(n);
    await search(61).expect(429);
  });
});

describe('addresses on Render', () => {
  const PROXIES = '162.158.0.1, 10.0.0.1';
  /** What is left of each sign-in limit, by its size. */
  async function tryFrom(app, forwardedFor) {
    const res = await request(app)
      .post('/api/auth/login')
      .set('X-Forwarded-For', forwardedFor)
      .send({ email: 'nobody@example.com', password: 'wrong password' })
      .expect(401);
    return Object.fromEntries(
      [...res.headers.ratelimit.matchAll(/"(\d+)-in-15min"; r=(\d+)/g)].map((m) => [m[1], +m[2]]),
    );
  }

  it('counts visitors of the site one by one', async () => {
    const app = createTestApp({ TRUST_PROXY_HOPS: 4 });
    await tryFrom(app, `203.0.113.1, 198.51.100.1, ${PROXIES}`);
    // The same visitor through another server of Vercel, then somebody else.
    expect(await tryFrom(app, `203.0.113.1, 198.51.100.2, ${PROXIES}`)).toMatchObject({ 10: 8 });
    expect(await tryFrom(app, `203.0.113.2, 198.51.100.1, ${PROXIES}`)).toMatchObject({ 10: 9 });
  });

  it('counts requests that make up addresses', async () => {
    const app = createTestApp({ TRUST_PROXY_HOPS: 4 });
    await tryFrom(app, `1.1.1.1, 203.0.113.9, ${PROXIES}`);
    const second = await tryFrom(app, `2.2.2.2, 203.0.113.9, ${PROXIES}`);
    expect(second).toEqual({ 10: 9, 50: 49, 200: 199, 500: 498 });
  });
});

describe('names', () => {
  it('cannot be invisible or turn the text around them', async () => {
    const rename = (name) => priya.send('patch', 'users/me', { name });
    await rename('\u200b\u2060').expect(400);
    const res = await rename('Omar\u202egnp.exe').expect(200);
    expect(res.body.data.user.name).toBe('Omargnp.exe');
    const family = '👨‍👩‍👧 Nair';
    expect((await rename(family)).body.data.user.name).toBe(family);
  });
});
