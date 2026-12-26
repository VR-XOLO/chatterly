import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { startChatServer } from './chatServer.js';
import { connectTestDatabase, dropTestDatabase } from './helpers.js';

let chat;
let server;
let register;
let connect;
let priya;
let omar;

beforeAll(connectTestDatabase);
afterAll(dropTestDatabase);
beforeEach(async () => {
  chat = await startChatServer();
  ({ server, register, connect } = chat);
  [priya, omar] = await Promise.all([register('priya'), register('omar')]);
});
afterEach(() => chat.stop());

describe('people search', () => {
  it('finds usernames by their start, without yourself', async () => {
    await register('omarion');
    expect((await priya.search('@OMA')).map((u) => u.username)).toEqual(['omar', 'omarion']);
    expect(await priya.search('mar')).toEqual([]);
    expect(await priya.search('priya')).toEqual([]);
  });

  it('needs a complete email and never shows it', async () => {
    const [found] = await priya.search('omar@example.com');
    expect(found.username).toBe('omar');
    expect(found).not.toHaveProperty('email');
    expect(await priya.search('omar@example.co')).toEqual([]);
  });

  it.each(['a', '.*', 'om(', ''])('refuses "%s"', async (q) => {
    await priya.send('get', `users/search?q=${encodeURIComponent(q)}`).expect(400);
  });
});

describe('requests', () => {
  it('show up as a chat for the sender and a request for the other person', async () => {
    const res = await priya.write(omar, 'Hi Omar').expect(201);
    expect(res.body.data.conversation).toMatchObject({
      status: 'pending',
      isRequester: true,
      lastSeq: 1,
      lastReadSeq: 1,
      person: { username: 'omar' },
      lastMessage: { text: 'Hi Omar', seq: 1 },
    });
    expect(await priya.list('chats')).toHaveLength(1);
    expect(await priya.list('requests')).toHaveLength(0);
    expect(await omar.list('chats')).toHaveLength(0);
    expect((await omar.list('requests'))[0]).toMatchObject({
      isRequester: false,
      lastSeq: 1,
      lastReadSeq: 0,
      person: { username: 'priya' },
    });
  });

  it('allow one message until accepted', async () => {
    const { id } = (await priya.write(omar)).body.data.conversation;
    expect((await priya.write(omar, 'Again').expect(409)).body.error.code).toBe('REQUEST_PENDING');
    await priya.send('post', `conversations/${id}/accept`).expect(403);

    await omar.send('post', `conversations/${id}/accept`).expect(200);
    await omar.send('post', `conversations/${id}/accept`).expect(200);
    expect(await omar.list('chats')).toHaveLength(1);
    await priya.write(omar, 'Now it works').expect(201);
  });

  it('can be declined without the sender noticing', async () => {
    const before = (await priya.write(omar)).body.data.conversation;
    await omar.send('post', `conversations/${before.id}/decline`).expect(200);
    expect(await omar.list('requests')).toHaveLength(0);
    await omar.send('get', `conversations/${before.id}`).expect(404);

    const after = await priya.send('get', `conversations/${before.id}`).expect(200);
    expect(after.body.data.conversation).toEqual(before);
    expect((await priya.write(omar).expect(409)).body.error.code).toBe('REQUEST_PENDING');
  });

  it('are accepted when the person who declined writes later', async () => {
    const { id } = (await priya.write(omar)).body.data.conversation;
    await omar.send('post', `conversations/${id}/decline`);
    const none = await omar.send('get', `conversations/direct/${priya.id}`).expect(200);
    expect(none.body.data.conversation).toBeNull();

    const res = await omar.write(priya, 'Sorry, hello').expect(201);
    expect(res.body.data.conversation).toMatchObject({ id, status: 'accepted' });
  });

  it('become one accepted chat when both write at the same moment', async () => {
    const results = await Promise.all([priya.write(omar, 'one'), omar.write(priya, 'two')]);
    expect(results.map((r) => r.status)).toEqual([201, 201]);
    expect(results[0].body.data.conversation.id).toBe(results[1].body.data.conversation.id);
    expect((await priya.list())[0].status).toBe('accepted');
    const messages = await mongoose.connection.collection('messages').find().toArray();
    expect(messages.map((m) => m.seq).sort()).toEqual([1, 2]);
  });

  it('are stored once when the same send arrives twice', async () => {
    const clientId = randomUUID();
    const results = await Promise.all([
      priya.write(omar, 'Hi', clientId),
      priya.write(omar, 'Hi', clientId),
    ]);
    expect(results.map((r) => r.status)).toEqual([201, 201]);
    expect(await mongoose.connection.collection('messages').countDocuments()).toBe(1);
  });

  it('refuse yourself, unknown people and empty messages', async () => {
    await priya.write(priya).expect(400);
    await priya.write({ id: 'f'.repeat(24) }).expect(404);
    await priya.write(omar, '   ').expect(400);
  });

  it('are private to their two members', async () => {
    const { id } = (await priya.write(omar)).body.data.conversation;
    const sam = await register('sam');
    await sam.send('get', `conversations/${id}`).expect(404);
    await sam.send('post', `conversations/${id}/accept`).expect(404);
    await sam.send('post', `conversations/${id}/decline`).expect(404);
  });
});

describe('chat list', () => {
  it('comes in pages, newest first, without gaps or repeats', async () => {
    const db = mongoose.connection;
    const id = () => new mongoose.Types.ObjectId();
    const me = new mongoose.Types.ObjectId(priya.id);
    const other = new mongoose.Types.ObjectId(omar.id);
    // Several share a date, which is where a cursor on the date alone would lose some.
    const chats = Array.from({ length: 35 }, (_, i) => ({
      _id: id(),
      type: 'direct',
      directKey: `${omar.id}:${priya.id}`,
      request: { status: 'accepted', requestedBy: other },
      lastSeq: 0,
      lastMessage: null,
      lastMessageAt: new Date(1_700_000_000_000 + Math.floor(i / 10) * 1000),
      updatedAt: new Date(),
    }));
    await db.collection('conversations').dropIndex('directKey_1');
    await db.collection('conversations').insertMany(chats);
    await db
      .collection('members')
      .insertMany(chats.map((c) => ({ conversationId: c._id, userId: me, lastReadSeq: 0 })));

    const first = (await priya.send('get', 'conversations')).body.data;
    expect(first.conversations).toHaveLength(30);
    const second = (await priya.send('get', `conversations?cursor=${first.nextCursor}`)).body.data;
    expect(second.nextCursor).toBeNull();
    const ids = [...first.conversations, ...second.conversations].map((c) => c.id);
    expect(new Set(ids).size).toBe(35);

    await db.collection('conversations').deleteMany({});
    await mongoose.model('Conversation').createIndexes();
  });
});

describe('sockets', () => {
  it('refuse a missing or wrong token', async () => {
    await expect(connect()).rejects.toThrow('UNAUTHENTICATED');
    await expect(connect('nope')).rejects.toThrow('UNAUTHENTICATED');
  });

  it('tell both people about a request and its answer', async () => {
    const [p, o] = await Promise.all([connect(priya.token), connect(omar.token)]);
    const { id } = (await priya.write(omar, 'Hi')).body.data.conversation;
    await expect.poll(o.names).toEqual(['message:new', 'request:new']);
    expect(o.events.at(-1)[1].conversation).toMatchObject({ id, isRequester: false });

    await omar.send('post', `conversations/${id}/accept`);
    await expect.poll(p.names).toEqual(['message:new', 'conversation:updated', 'request:accepted']);
    expect(p.events.at(-1)[1].conversation.status).toBe('accepted');
  });

  it('tell nobody else, and never reveal a decline', async () => {
    const sam = await register('sam');
    const [p, s, o] = await Promise.all([priya, sam, omar].map((person) => connect(person.token)));
    const { id } = (await priya.write(omar)).body.data.conversation;
    await omar.send('post', `conversations/${id}/decline`);
    await expect.poll(o.names).toEqual(['message:new', 'request:new', 'conversation:removed']);
    expect(p.names()).toEqual(['message:new', 'conversation:updated']);
    expect(s.names()).toEqual([]);
  });

  it('close when the session ends', async () => {
    const { socket } = await connect(priya.token);
    const { socket: untouched } = await connect(omar.token);
    await priya.send('post', 'auth/logout-all').expect(200);
    await expect.poll(() => socket.connected).toBe(false);
    expect(untouched.connected).toBe(true);
  });

  it('stay open in the browser that changed the password', async () => {
    const login = await request(server)
      .post('/api/auth/login')
      .send({ email: 'priya@example.com', password: 'long enough' });
    const [here, elsewhere] = await Promise.all([
      connect(priya.token),
      connect(login.body.data.accessToken),
    ]);
    await priya
      .send('post', 'users/me/password', {
        currentPassword: 'long enough',
        newPassword: 'even longer now',
      })
      .expect(200);
    await expect.poll(() => elsewhere.socket.connected).toBe(false);
    expect(here.socket.connected).toBe(true);
  });
});
