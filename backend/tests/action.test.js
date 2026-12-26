import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { startChatServer } from './chatServer.js';
import { connectTestDatabase, dropTestDatabase } from './helpers.js';

let chat;
let files;
let storage;
let priya;
let omar;
let sam;
let id;

beforeAll(connectTestDatabase);
afterAll(dropTestDatabase);
beforeEach(async () => {
  files = new Set();
  storage = {
    signUpload: (fields) => ({ url: 'https://upload.example', fields }),
    inspectMany: async (ids) => new Map(ids.map((x) => [x, { bytes: 1, version: 1 }])),
    remove: vi.fn(async (publicId) => files.delete(publicId)),
    fileUrl: (publicId) => `https://files.example/${publicId}`,
  };
  chat = await startChatServer({ storage });
  [priya, omar, sam] = await Promise.all(['priya', 'omar', 'sam'].map((n) => chat.register(n)));
  id = await connectPeople(priya, omar);
});
afterEach(() => chat.stop());

async function connectPeople(a, b) {
  const chatId = (await a.write(b, 'First')).body.data.conversation.id;
  await b.send('post', `conversations/${chatId}/accept`).expect(200);
  return chatId;
}
const say = async (person, text, fields = {}, chatId = id) => {
  const body = { text, clientId: randomUUID(), ...fields };
  const res = await person.send('post', `conversations/${chatId}/messages`, body);
  if (res.status !== 201) throw new Error(`Refused: ${JSON.stringify(res.body)}`);
  return res.body.data.message;
};
async function withFile() {
  const body = { kind: 'file', format: 'pdf', bytes: 1 };
  const signed = await priya.send('post', 'uploads/signature', body);
  const publicId = signed.body.data.fields.public_id;
  files.add(publicId);
  return {
    publicId,
    message: await say(priya, '', { attachments: [{ publicId, name: 'a.pdf' }] }),
  };
}
const act = (person, method, message, path = '', body) =>
  person.send(method, `messages/${message.id}${path}`, body);
const change = async (person, text, message) => act(person, 'patch', message, '', { text });
const erase = (person, message, who = 'everyone') => act(person, 'delete', message, `?for=${who}`);
const react = (person, message, emoji) => act(person, 'put', message, '/reaction', { emoji });
const forward = (person, message, chats) =>
  act(person, 'post', message, '/forward', {
    targets: chats.map((conversationId) => ({ conversationId, clientId: randomUUID() })),
  });
const history = async (person, chatId = id) =>
  (await person.send('get', `conversations/${chatId}/messages`)).body.data.messages;
const seen = async (person, message, chatId) =>
  (await history(person, chatId)).find((m) => m.id === message.id);
const lastOf = async (person) => (await person.list()).find((c) => c.id === id).lastMessage;
const age = (message, ms) =>
  mongoose.connection
    .collection('messages')
    .updateOne(
      { _id: new mongoose.Types.ObjectId(message.id) },
      { $set: { createdAt: new Date(Date.now() - ms) } },
    );
const updates = ({ events }) =>
  events.filter(([name]) => name === 'message:updated').map(([, { message }]) => message);
const MINUTE = 60_000;

describe('replying', () => {
  it('keeps a short copy, also for files', async () => {
    const { message } = await withFile();
    const long = await say(omar, 'x'.repeat(500), { replyToId: message.id });
    expect(long.replyTo).toEqual({
      id: message.id,
      seq: message.seq,
      senderId: priya.id,
      text: '',
      attachments: [{ kind: 'file', name: 'a.pdf' }],
      isDeleted: false,
    });
    expect((await say(priya, 'Short', { replyToId: long.id })).replyTo.text).toHaveLength(200);
  });

  it('works only within a chat, and not to what someone may not see', async () => {
    const other = await connectPeople(omar, sam);
    const elsewhere = await say(omar, 'Elsewhere', {}, other);
    await expect(say(omar, 'Hi', { replyToId: elsewhere.id })).rejects.toThrow('MESSAGE_NOT_FOUND');
    await expect(say(omar, 'Hi', { replyToId: 'f'.repeat(24) })).rejects.toThrow('NOT_FOUND');
    await expect(say(omar, 'Hi', { replyToId: 'x' })).rejects.toThrow('VALIDATION');
  });

  it('follows the original when it is edited or deleted', async () => {
    const original = await say(priya, 'At five');
    const reply = await say(omar, 'Fine', { replyToId: original.id });
    await change(priya, 'At six', original);
    expect((await seen(omar, reply)).replyTo.text).toBe('At six');
    await erase(priya, original).expect(200);
    expect((await seen(omar, reply)).replyTo).toMatchObject({ text: '', isDeleted: true });
    expect((await say(omar, 'What?', { replyToId: original.id })).replyTo.isDeleted).toBe(true);
  });

  it('never keeps a quote of something deleted at the same moment', async () => {
    for (let i = 0; i < 5; i += 1) {
      const original = await say(priya, 'Secret');
      await Promise.all([
        erase(priya, original).expect(200),
        ...[1, 2, 3].map(() => say(omar, 'Reply', { replyToId: original.id })),
      ]);
    }
    expect(JSON.stringify(await history(omar))).not.toContain('Secret');
  });
});

describe('editing', () => {
  it('shows the new text to everyone, also in the chat list', async () => {
    const o = await chat.connect(omar.token);
    const message = await say(priya, 'Helo');
    const res = await change(priya, ' Hello ', message).then((r) => r.body.data.message);
    expect(res).toMatchObject({ text: 'Hello', editedAt: expect.any(String) });
    await expect.poll(() => updates(o)).toEqual([res]);
    expect((await lastOf(omar)).text).toBe('Hello');
    expect((await omar.list())[0].lastSeq).toBe(message.seq);

    await change(priya, 'Hello', message);
    expect((await seen(omar, message)).updatedAt).toBe(res.updatedAt);
    const newer = await say(omar, 'Newer');
    await change(priya, 'Hello!', message);
    expect((await lastOf(omar)).text).toBe(newer.text);
  });

  it('is for the sender, for 15 minutes, and not for forwarded or empty messages', async () => {
    const message = await say(priya, 'Mine');
    expect((await change(omar, 'Not yours', message)).status).toBe(403);
    expect((await change(sam, 'Outsider', message)).status).toBe(404);
    expect((await change(priya, ' ', message)).status).toBe(400);
    await age(message, 14 * MINUTE);
    expect((await change(priya, 'In time', message)).status).toBe(200);
    await age(message, 16 * MINUTE);
    expect((await change(priya, 'Late', message)).body.error.code).toBe('TOO_LATE');

    const other = await connectPeople(priya, sam);
    await forward(priya, message, [other]).expect(201);
    const [copy] = (await history(priya, other)).slice(-1);
    expect((await change(priya, 'Changed', copy)).body.error.code).toBe('NOT_EDITABLE');
    const { message: withPdf } = await withFile();
    expect((await change(priya, '', withPdf)).status).toBe(200);
  });
});

describe('deleting for everyone', () => {
  it('removes the content everywhere, and the file', async () => {
    const o = await chat.connect(omar.token);
    const { message, publicId } = await withFile();
    await react(omar, message, '👍').expect(200);
    await erase(priya, message).expect(200);
    await erase(priya, message).expect(200);
    const gone = await seen(omar, message);
    expect(gone).toMatchObject({ text: '', attachments: [], reactions: [], seq: message.seq });
    expect(gone.deletedAt).toEqual(expect.any(String));
    await expect.poll(() => updates(o).at(-1)).toEqual(gone);
    expect(await lastOf(omar)).toMatchObject({ isDeleted: true, attachments: [] });
    expect(storage.remove.mock.calls).toEqual([[publicId, 'raw']]);
    expect(
      (await omar.send('get', `conversations/${id}/shared?kind=file`)).body.data.items,
    ).toEqual([]);
    for (const res of [
      await change(priya, 'Back', message),
      await react(omar, message, '👍'),
      await forward(omar, message, [id]),
      await act(priya, 'get', message, '/receipts'),
    ]) {
      expect(res.status).toBe(404);
    }
  });

  it('is for the sender, for 48 hours', async () => {
    const message = await say(priya, 'Mine');
    await erase(omar, message).expect(403);
    await erase(sam, message).expect(404);
    await age(message, 49 * 60 * MINUTE);
    expect((await erase(priya, message).expect(403)).body.error.code).toBe('TOO_LATE');
    await erase(priya, message, 'nobody').expect(400);
  });

  it('keeps a file while a forwarded copy uses it', async () => {
    const other = await connectPeople(priya, sam);
    const { message, publicId } = await withFile();
    await forward(priya, message, [other]).expect(201);
    await erase(priya, message).expect(200);
    expect(files.has(publicId)).toBe(true);
    const [copy] = (await history(priya, other)).slice(-1);
    expect(copy.attachments).toHaveLength(1);
    await erase(priya, copy).expect(200);
    expect(files.has(publicId)).toBe(false);
  });

  it('tries a file again when Cloudinary fails', async () => {
    const { message, publicId } = await withFile();
    storage.remove.mockRejectedValueOnce(new Error('down'));
    await erase(priya, message).expect(200);
    expect(files.has(publicId)).toBe(true);
    await chat.app.locals.removeAbandonedUploads(Date.now() + 25 * 60 * MINUTE);
    expect(files.has(publicId)).toBe(false);
  });

  it('never leaves a forwarded copy without its file', async () => {
    const other = await connectPeople(priya, sam);
    for (let i = 0; i < 4; i += 1) {
      const { message } = await withFile();
      await Promise.all([forward(priya, message, [other]), erase(priya, message)]);
    }
    const kept = await mongoose.connection
      .collection('messages')
      .find({ 'attachments.publicId': { $exists: true } })
      .toArray();
    kept.forEach((m) => expect(files.has(m.attachments[0].publicId)).toBe(true));
  });
});

describe('deleting for me', () => {
  it('hides it from one person only, in all their tabs', async () => {
    const [o, p] = [await chat.connect(omar.token), await chat.connect(priya.token)];
    const { message } = await withFile();
    await erase(omar, message, 'me').expect(200);
    const hidden = await seen(omar, message);
    expect(hidden).toMatchObject({ isHidden: true, attachments: [], seq: message.seq });
    await expect.poll(() => updates(o)).toEqual([hidden]);
    expect(updates(p)).toEqual([]);
    expect(await lastOf(omar)).toMatchObject({ isHidden: true, attachments: [] });
    expect((await lastOf(priya)).attachments).toHaveLength(1);
    expect((await seen(priya, message)).attachments).toHaveLength(1);
    const shared = async (person) =>
      (await person.send('get', `conversations/${id}/shared?kind=file`)).body.data.items.length;
    expect([await shared(omar), await shared(priya)]).toEqual([0, 1]);
    await react(priya, message, '👍').expect(200);
    await expect.poll(() => updates(p)).toHaveLength(1);
    await expect.poll(() => updates(o)).toHaveLength(2);
    expect(updates(o)[1]).toMatchObject({ isHidden: true, attachments: [], reactions: [] });
    await say(priya, 'Next');
    expect(await lastOf(omar)).toMatchObject({ isHidden: false, text: 'Next' });
  });
});

describe('reactions', () => {
  it('are one per person, changeable and removable', async () => {
    const p = await chat.connect(priya.token);
    const message = await say(priya, 'Party on Friday');
    await react(omar, message, '👍').expect(200);
    await react(priya, message, '🎉').expect(200);
    await react(omar, message, '❤️').expect(200);
    expect((await seen(omar, message)).reactions).toEqual([
      { userId: omar.id, emoji: '❤️' },
      { userId: priya.id, emoji: '🎉' },
    ]);
    await act(omar, 'delete', message, '/reaction').expect(200);
    await expect
      .poll(() => updates(p).at(-1)?.reactions)
      .toEqual([{ userId: priya.id, emoji: '🎉' }]);
    await Promise.all(['👍', '😂', '😮', '👍'].map((emoji) => react(omar, message, emoji)));
    expect((await seen(omar, message)).reactions).toHaveLength(2);
    expect((await lastOf(omar)).text).toBe('Party on Friday');
  });

  it.each(['👍🏽', '👨‍👩‍👧', '🇵🇹', '1️⃣'])('accept %s', async (emoji) => {
    await react(omar, await say(priya, 'Hi'), emoji).expect(200);
  });

  it.each(['a', '👍👍', '', '1', '<b>'])('refuse "%s"', async (emoji) => {
    await react(omar, await say(priya, 'Hi'), emoji).expect(400);
  });

  it('need an accepted chat and access to it', async () => {
    const pending = (await sam.write(priya)).body.data.conversation.id;
    const [request] = await history(sam, pending);
    await react(priya, request, '👍').expect(409);
    await react(omar, request, '👍').expect(404);
  });
});

describe('forwarding', () => {
  it('sends a marked copy without reply, reactions or doubles', async () => {
    const other = await connectPeople(omar, sam);
    const first = await say(priya, 'First');
    const message = await say(priya, 'Look at this', { replyToId: first.id });
    await react(omar, message, '👍');
    const body = { targets: [{ conversationId: other, clientId: randomUUID() }] };
    const res = await act(omar, 'post', message, '/forward', body).expect(201);
    await act(omar, 'post', message, '/forward', body).expect(201);
    expect(res.body.data.conversations[0]).toMatchObject({ id: other, lastSeq: 2 });
    const received = await history(sam, other);
    expect(received).toHaveLength(2);
    expect(received[1]).toMatchObject({
      text: 'Look at this',
      isForwarded: true,
      senderId: omar.id,
      reactions: [],
    });
    expect(received[1]).not.toHaveProperty('replyTo');
  });

  it('checks every chat first, and allows up to 5', async () => {
    const other = await connectPeople(omar, sam);
    const message = await say(priya, 'Hi');
    await forward(omar, message, [other, 'f'.repeat(24)]).expect(404);
    const pending = (await omar.write(await chat.register('lena'))).body.data.conversation.id;
    await forward(omar, message, [other, pending]).expect(409);
    expect(await history(sam, other)).toHaveLength(1);
    await forward(omar, message, Array(6).fill(other)).expect(400);
    await forward(omar, message, [other, other]).expect(400);
    await forward(sam, message, [other]).expect(404);
  });
});

it('hides messages from before someone joined a group from every action', async () => {
  await connectPeople(priya, sam);
  const body = { name: 'Trip', memberIds: [omar.id], clientId: randomUUID() };
  const group = (await priya.send('post', 'conversations/group', body)).body.data.conversation.id;
  const early = await say(priya, 'Early', {}, group);
  await priya.send('post', `conversations/${group}/members`, { userIds: [sam.id] }).expect(200);
  await react(sam, early, '👍').expect(404);
  await forward(sam, early, [group]).expect(404);
  await erase(sam, early, 'me').expect(404);
  await expect(say(sam, 'Hi', { replyToId: early.id }, group)).rejects.toThrow('NOT_FOUND');

  // Changes to it would carry its text, so they do not reach the new member either.
  const [s, o] = [await chat.connect(sam.token), await chat.connect(omar.token)];
  await react(omar, early, '👍').expect(200);
  await change(priya, 'Early, edited', early);
  const late = await say(priya, 'Late', {}, group);
  await react(omar, late, '👍').expect(200);
  await expect.poll(() => updates(o).map((m) => m.id)).toEqual([early.id, early.id, late.id]);
  await expect.poll(() => updates(s).map((m) => m.id)).toEqual([late.id]);
  const [created] = await history(priya, group);
  await react(priya, created, '👍').expect(404);
});
