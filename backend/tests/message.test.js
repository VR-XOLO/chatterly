import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { startChatServer } from './chatServer.js';
import { connectTestDatabase, dropTestDatabase } from './helpers.js';

let chat;
let priya;
let omar;
let id;

const messages = async (person, query = '') =>
  (await person.send('get', `conversations/${id}/messages${query}`).expect(200)).body.data;
const seqs = (list) => list.map((message) => message.seq);
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

/** Stores many messages at once, continuing after the first one. */
async function addHistory(count) {
  const conversationId = new mongoose.Types.ObjectId(id);
  const old = new Date('2026-01-01');
  await mongoose.connection.collection('messages').insertMany(
    range(2, count + 1).map((seq) => ({
      conversationId,
      seq,
      senderId: new mongoose.Types.ObjectId(priya.id),
      clientId: randomUUID(),
      type: 'text',
      text: `Message ${seq}`,
      createdAt: old,
      updatedAt: old,
    })),
  );
  await mongoose.connection
    .collection('conversations')
    .updateOne({ _id: conversationId }, { $set: { lastSeq: count + 1 } });
}

beforeAll(connectTestDatabase);
afterAll(dropTestDatabase);
beforeEach(async () => {
  chat = await startChatServer();
  [priya, omar] = await Promise.all([chat.register('priya'), chat.register('omar')]);
  id = (await priya.write(omar, 'First')).body.data.conversation.id;
  await omar.send('post', `conversations/${id}/accept`).expect(200);
});
afterEach(() => chat.stop());

describe('sending', () => {
  it('stores the message and moves the chat', async () => {
    const res = await omar.say(id, '  Hi\nthere  ').expect(201);
    expect(res.body.data.message).toMatchObject({ seq: 2, senderId: omar.id, text: 'Hi\nthere' });
    expect(res.body.data.conversation).toMatchObject({
      lastSeq: 2,
      lastReadSeq: 2,
      lastMessage: { text: 'Hi\nthere', seq: 2 },
    });
    expect((await priya.list())[0]).toMatchObject({ lastSeq: 2, lastReadSeq: 1 });
  });

  it('numbers parallel messages without gaps or doubles', async () => {
    const results = await Promise.all(
      range(1, 20).map((i) => (i % 2 ? priya : omar).say(id, `Parallel ${i}`)),
    );
    expect(results.every((res) => res.status === 201)).toBe(true);
    const { messages: stored } = await messages(priya);
    expect(seqs(stored)).toEqual(range(1, 21));
    expect(new Set(stored.map((message) => message.text)).size).toBe(21);
    const [conversation] = await priya.list();
    expect(conversation.lastSeq).toBe(21);
    expect(conversation.lastMessage.text).toBe(stored.at(-1).text);
  });

  it('stores a repeated send once, also when both arrive together', async () => {
    const clientId = randomUUID();
    const { events } = await chat.connect(omar.token);
    const results = await Promise.all([1, 2, 3].map(() => priya.say(id, 'Once', clientId)));
    results.push(await priya.say(id, 'Once', clientId));
    expect(results.map((res) => res.status)).toEqual([201, 201, 201, 201]);
    expect(new Set(results.map((res) => res.body.data.message.id)).size).toBe(1);
    expect(seqs((await messages(priya)).messages)).toEqual([1, 2]);
    await omar.say(id, 'Marker');
    await expect
      .poll(() => events.filter(([name]) => name === 'message:new').map(([, e]) => e.message.text))
      .toEqual(['Once', 'Marker']);
  });

  it('refuses empty and very long messages', async () => {
    await priya.say(id, ' \n ').expect(400);
    await priya.say(id, 'a'.repeat(4001)).expect(400);
    await priya.say(id, 'a'.repeat(4000)).expect(201);
    expect((await omar.list())[0].lastMessage.text).toHaveLength(200);
  });

  it('refuses a second message while the request is waiting', async () => {
    const sam = await chat.register('sam');
    const request = (await sam.write(omar)).body.data.conversation;
    expect((await sam.say(request.id).expect(409)).body.error.code).toBe('REQUEST_PENDING');
    await omar.say(request.id).expect(201);
    await sam.say(request.id).expect(201);
  });

  it('refuses an id that was used in another chat', async () => {
    const sam = await chat.register('sam');
    const clientId = randomUUID();
    await priya.write(sam, 'Hello', clientId);
    expect((await priya.say(id, 'Hello', clientId).expect(409)).body.error.code).toBe(
      'CLIENT_ID_USED',
    );
  });
});

describe('access', () => {
  it('is for members only', async () => {
    const sam = await chat.register('sam');
    const { events } = await chat.connect(sam.token);
    await sam.say(id).expect(404);
    await sam.send('get', `conversations/${id}/messages`).expect(404);
    await sam.send('post', `conversations/${id}/read`, { seq: 1 }).expect(404);
    await priya.say(id);
    expect(events.map(([name]) => name)).toEqual(['ready']);
  });
});

describe('history', () => {
  it('comes in pages, newest first', async () => {
    await addHistory(70);
    const newest = await messages(omar);
    expect(seqs(newest.messages)).toEqual(range(22, 71));
    expect(newest.hasOlder).toBe(true);
    const older = await messages(omar, '?before=22');
    expect(seqs(older.messages)).toEqual(range(1, 21));
    expect(older.hasOlder).toBe(false);
    const large = await messages(omar, '?before=71&limit=60');
    expect(seqs(large.messages)).toEqual(range(11, 70));
    await omar.send('get', `conversations/${id}/messages?limit=5000`).expect(400);
  });

  it('catches up on new and changed messages', async () => {
    await addHistory(5);
    const changedSince = '2026-01-01T00:00:00.000Z';
    await mongoose.connection
      .collection('messages')
      .updateOne({ seq: 3 }, { $set: { text: 'Edited', updatedAt: new Date() } });
    await priya.say(id, 'New');

    const all = await messages(omar, `?after=6&changedSince=2026-02-01T00:00:00.000Z`);
    expect(all.isComplete).toBe(true);
    // Message 1 is recent too, because this test only just started the chat.
    expect(seqs(all.messages)).toEqual([1, 3, 7]);
    expect(seqs((await messages(omar, '?after=6')).messages)).toEqual([7]);
    await omar
      .send('get', `conversations/${id}/messages?after=1&before=2&changedSince=${changedSince}`)
      .expect(400);
  });

  it('says so when too much was missed', async () => {
    await addHistory(202);
    expect(await messages(omar, '?after=1')).toEqual({
      messages: [],
      isComplete: false,
      aiReplies: [],
    });
    expect((await messages(omar, '?after=3')).messages).toHaveLength(200);
  });
});

describe('reading', () => {
  it('only moves forward, not past the end, and reaches other tabs', async () => {
    await priya.say(id);
    await priya.say(id);
    const { events } = await chat.connect(omar.token);
    const read = async (seq) =>
      (await omar.send('post', `conversations/${id}/read`, { seq }).expect(200)).body.data
        .lastReadSeq;
    expect(await read(2)).toBe(2);
    expect(await read(1)).toBe(2);
    expect(await read(99)).toBe(3);
    await expect.poll(() => events.at(-1)).toEqual(['conversation:read', { id, lastReadSeq: 3 }]);
    expect((await priya.list())[0].lastReadSeq).toBe(3);
  });
});
