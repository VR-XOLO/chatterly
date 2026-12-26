import { randomUUID } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { startChatServer } from './chatServer.js';
import { connectTestDatabase, dropTestDatabase } from './helpers.js';

let chat;
let files;
let storage;
let priya;
let omar;
let lena;
let sam;
let id;

const connectPeople = async (a, b) => {
  const { conversation } = (await a.write(b)).body.data;
  await b.send('post', `conversations/${conversation.id}/accept`).expect(200);
};
const createGroup = (person, members, fields) =>
  person.send('post', 'conversations/group', {
    name: 'Trip',
    memberIds: members.map((m) => m.id),
    clientId: randomUUID(),
    ...fields,
  });
const act = (person, method, path = '', body) =>
  person.send(method, `conversations/${id}${path}`, body);
const members = async (person = priya) => (await act(person, 'get', '/members')).body.data;
const roles = async (person) =>
  Object.fromEntries((await members(person)).members.map((m) => [m.username, m.role]));
const history = async (person) => (await act(person, 'get', '/messages')).body.data.messages;
const events = async (person) => (await history(person)).map((m) => m.system?.event ?? m.text);
const groupsOf = async (person) => (await person.list()).filter((c) => c.type === 'group');
const only = (connection, name) =>
  connection.events.filter(([n]) => n === name).map(([, payload]) => payload);

beforeAll(connectTestDatabase);
afterAll(dropTestDatabase);
beforeEach(async () => {
  files = new Map();
  storage = {
    inspect: async (publicId) => files.get(publicId) ?? null,
    remove: vi.fn(async () => {}),
    avatarUrl: (publicId, version) => `https://img.example/${version}/${publicId}`,
  };
  chat = await startChatServer({ storage });
  [priya, omar, lena, sam] = await Promise.all(
    ['priya', 'omar', 'lena', 'sam'].map((name) => chat.register(name)),
  );
  await Promise.all([omar, lena, sam].map((person) => connectPeople(priya, person)));
  const res = await createGroup(priya, [omar, lena]);
  id = res.body.data.conversation?.id;
});
afterEach(() => chat.stop());

describe('creating a group', () => {
  it('makes the creator admin and shows it to everyone', async () => {
    expect(await roles()).toEqual({ priya: 'admin', omar: 'member', lena: 'member' });
    expect((await groupsOf(omar))[0]).toMatchObject({
      name: 'Trip',
      person: null,
      memberCount: 3,
      role: 'member',
      status: 'accepted',
      lastSeq: 1,
      lastReadSeq: 0,
      lastMessage: { type: 'system', system: { event: 'created' }, names: { [priya.id]: 'priya' } },
    });
    expect(await omar.list('requests')).toEqual([]);
  });

  it('happens once when the request is repeated', async () => {
    const clientId = randomUUID();
    const [a, b] = await Promise.all([
      createGroup(priya, [sam], { clientId }),
      createGroup(priya, [sam], { clientId }),
    ]);
    const again = await createGroup(priya, [sam], { clientId });
    const ids = [a, b, again].map((res) => res.body.data.conversation.id);
    expect(new Set(ids).size).toBe(1);
    expect(await groupsOf(sam)).toHaveLength(1);
  });

  it('needs a name, another person, and an accepted chat with each', async () => {
    await createGroup(priya, [omar], { name: ' ' }).expect(400);
    await createGroup(priya, []).expect(400);
    await createGroup(priya, [priya]).expect(400);
    const res = await createGroup(omar, [priya, lena]).expect(403);
    expect(res.body.error.code).toBe('NOT_A_CONTACT');
    await omar.write(lena);
    await createGroup(omar, [lena]).expect(403);
    const many = Array.from({ length: 100 }, (_, i) => ({ id: String(i).padStart(24, '0') }));
    expect((await createGroup(priya, many).expect(400)).body.error.code).toBe('GROUP_FULL');
  });

  it('lists who can be added', async () => {
    const contacts = async (person) =>
      (await person.send('get', 'conversations/contacts')).body.data.people.map((p) => p.username);
    expect(await contacts(priya)).toEqual(['lena', 'omar', 'sam']);
    expect(await contacts(omar)).toEqual(['priya']);
  });
});

describe('permissions', () => {
  const adminActions = () => [
    ['patch', '', { name: 'New' }],
    ['put', '/avatar', { publicId: 'x' }],
    ['delete', '/avatar'],
    ['post', '/members', { userIds: [sam.id] }],
    ['patch', `/members/${lena.id}`, { role: 'admin' }],
    ['delete', `/members/${lena.id}`],
  ];

  it('allow admin actions to admins only', async () => {
    files.set(`chatterly/avatars/${omar.id}/a`, { bytes: 1, format: 'jpg', version: 1 });
    for (const [method, path, body] of adminActions()) {
      const sent =
        path === '/avatar' && body ? { publicId: `chatterly/avatars/${omar.id}/a` } : body;
      const res = await act(omar, method, path, sent);
      expect([method, path, res.status]).toEqual([method, path, 403]);
    }
    expect(await roles()).toEqual({ priya: 'admin', omar: 'member', lena: 'member' });
    expect((await groupsOf(priya))[0].name).toBe('Trip');
  });

  it('hide the group from everyone else', async () => {
    const reads = [
      ['get', ''],
      ['get', '/messages'],
      ['get', '/members'],
      ['post', '/leave'],
      ['post', '/messages', { text: 'Hi', clientId: randomUUID() }],
      ['post', '/read', { seq: 1 }],
    ];
    for (const [method, path, body] of [...reads, ...adminActions().slice(3), ['patch', '', {}]]) {
      const res = await act(sam, method, path, body);
      expect([method, path, res.status]).toEqual([method, path, 404]);
    }
  });

  it('do not apply group actions to other chats', async () => {
    const direct = (await omar.list()).find((c) => c.type === 'direct');
    await omar.send('post', `conversations/${direct.id}/leave`).expect(400);
    await omar.send('patch', `conversations/${direct.id}`, { name: 'X' }).expect(400);
  });
});

describe('details', () => {
  it('change with a message each, and none when nothing changed', async () => {
    await act(priya, 'patch', '', { name: 'Beach', description: 'June' }).expect(200);
    const res = await act(priya, 'patch', '', { name: 'Beach', description: 'June' }).expect(200);
    expect(res.body.data.conversation).toMatchObject({ name: 'Beach', description: 'June' });
    expect(await events(omar)).toEqual(['created', 'renamed', 'description']);
    expect((await history(omar))[1].system.name).toBe('Beach');
  });

  it('keep one photo, uploaded by the admin who sets it', async () => {
    const [first, second] = ['a', 'b'].map((n) => `chatterly/avatars/${priya.id}/${n}`);
    files.set(first, { bytes: 1, format: 'jpg', version: 1 });
    files.set(second, { bytes: 1, format: 'jpg', version: 2 });
    await act(priya, 'put', '/avatar', { publicId: `chatterly/avatars/${omar.id}/a` }).expect(400);
    await act(priya, 'put', '/avatar', { publicId: first }).expect(200);
    await act(priya, 'put', '/avatar', { publicId: second }).expect(200);
    expect(storage.remove.mock.calls).toEqual([[first, 'image']]);
    expect((await groupsOf(omar))[0].avatarUrl).toContain(second);
    await act(priya, 'delete', '/avatar').expect(200);
    await act(priya, 'delete', '/avatar').expect(200);
    expect((await groupsOf(omar))[0].avatarUrl).toBeNull();
    expect(storage.remove).toHaveBeenCalledTimes(2);
    expect(await events(omar)).toEqual(['created', 'photo', 'photo', 'photoRemoved']);
  });

  it('can include a photo from the start', async () => {
    const photoId = `chatterly/avatars/${priya.id}/a`;
    files.set(photoId, { bytes: 1, format: 'jpg', version: 1 });
    const res = await createGroup(priya, [omar], { photoId }).expect(201);
    expect(res.body.data.conversation.avatarUrl).toContain(photoId);
  });
});

describe('membership', () => {
  it('shows new members nothing from before they joined', async () => {
    await priya.say(id, 'Secret').expect(201);
    await act(priya, 'post', '/members', { userIds: [sam.id, omar.id] }).expect(200);
    await priya.say(id, 'Welcome').expect(201);
    expect(await events(sam)).toEqual(['added', 'Welcome']);
    expect((await history(sam))[0].system.userIds).toEqual([sam.id]);
    expect((await groupsOf(sam))[0]).toMatchObject({ lastSeq: 4, lastReadSeq: 2 });
    const caughtUp = await act(sam, 'get', '/messages?after=0&changedSince=2020-01-01T00:00:00Z');
    expect(caughtUp.body.data.messages).toHaveLength(2);
    expect((await act(sam, 'get', '/messages?before=3')).body.data.messages).toEqual([]);
    // Someone already in the group is not added again.
    await act(priya, 'post', '/members', { userIds: [omar.id] }).expect(200);
    expect(await events(omar)).toHaveLength(4);
  });

  it('ends all access at once when someone is removed', async () => {
    const o = await chat.connect(omar.token);
    const l = await chat.connect(lena.token);
    await omar.say(id, 'I was here').expect(201);
    await act(priya, 'delete', `/members/${omar.id}`).expect(200);
    await priya.say(id, 'Now without Omar').expect(201);
    await expect.poll(() => only(l, 'message:new').length).toBe(3);

    expect(only(o, 'conversation:removed')).toEqual([{ id }]);
    expect(only(o, 'message:new').map(({ message }) => message.text)).toEqual(['I was here']);
    expect(o.names().at(-1)).toBe('conversation:removed');
    await act(omar, 'get', '/messages').expect(404);
    await omar.say(id).expect(404);
    expect(await groupsOf(omar)).toEqual([]);
    o.socket.emit('typing:start', { id });
    // A new connection does not get back in either.
    const again = await chat.connect(omar.token);
    await priya.say(id, 'Still without');
    await wait(100);
    expect(only(again, 'message:new')).toEqual([]);
    expect(only(l, 'typing:start')).toEqual([]);
    // His old messages keep his name.
    expect((await members()).former.map((p) => p.username)).toEqual(['omar']);
  });

  it('starts over for someone who is added again', async () => {
    await act(priya, 'patch', `/members/${omar.id}`, { role: 'admin' }).expect(200);
    await act(priya, 'delete', `/members/${omar.id}`).expect(200);
    await priya.say(id, 'Meanwhile');
    const o = await chat.connect(omar.token);
    await act(priya, 'post', '/members', { userIds: [omar.id] }).expect(200);
    await expect.poll(() => o.names()).toEqual(['message:new', 'conversation:new']);
    expect(await events(omar)).toEqual(['added']);
    expect(await roles()).toEqual({ priya: 'admin', omar: 'member', lena: 'member' });
    await priya.say(id, 'Hello again');
    await expect.poll(() => only(o, 'message:new').length).toBe(2);
  });

  it('never leaves a message behind from someone being removed', async () => {
    const results = await Promise.all([
      act(priya, 'delete', `/members/${omar.id}`),
      ...Array.from({ length: 5 }, (_, i) => omar.say(id, `Late ${i}`)),
    ]);
    expect(results[0].status).toBe(200);
    const all = await events(priya);
    expect(all.at(-1)).toBe('removed');
    expect(results.slice(1).filter((r) => r.status === 201)).toHaveLength(all.length - 2);
  });
});

describe('roles', () => {
  it('can be given and taken, but never from the last admin', async () => {
    const role = (person, value) => act(priya, 'patch', `/members/${person.id}`, { role: value });
    expect((await role(priya, 'member').expect(409)).body.error.code).toBe('LAST_ADMIN');
    await role(omar, 'admin').expect(200);
    await role(omar, 'admin').expect(200);
    await act(omar, 'patch', '', { name: 'By Omar' }).expect(200);
    await role(omar, 'member').expect(200);
    await role(sam, 'admin').expect(404);
    expect(await events(lena)).toEqual(['created', 'promoted', 'renamed', 'demoted']);
  });

  it('keep an admin when two step down at the same moment', async () => {
    await act(priya, 'patch', `/members/${omar.id}`, { role: 'admin' }).expect(200);
    const results = await Promise.all([
      act(priya, 'patch', `/members/${priya.id}`, { role: 'member' }),
      act(omar, 'patch', `/members/${omar.id}`, { role: 'member' }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(Object.values(await roles()).filter((r) => r === 'admin')).toHaveLength(1);
  });

  it('pass to the longest-standing member when the last admin leaves', async () => {
    await act(priya, 'delete', `/members/${omar.id}`);
    await act(priya, 'post', '/members', { userIds: [omar.id] });
    await act(priya, 'delete', `/members/${priya.id}`).expect(400);
    await act(priya, 'post', '/leave').expect(200);
    expect(await roles(lena)).toEqual({ lena: 'admin', omar: 'member' });
    expect((await events(lena)).slice(-2)).toEqual(['left', 'inherited']);
    expect(await groupsOf(priya)).toEqual([]);
    await act(omar, 'post', '/leave').expect(200);
    expect((await events(lena)).at(-1)).toBe('left');
    await act(lena, 'post', '/leave').expect(200);
    expect(await groupsOf(lena)).toEqual([]);
  });
});

describe('receipts', () => {
  it('wait for everyone, and list who is where', async () => {
    const p = await chat.connect(priya.token);
    const { message } = (await priya.say(id, 'Who is in?')).body.data;
    const list = async (person = priya, messageId = message.id) => {
      const res = await person.send('get', `messages/${messageId}/receipts`);
      return res.body.data
        ? Object.fromEntries(
            Object.entries(res.body.data).map(([key, people]) => [key, people.map((x) => x.name)]),
          )
        : res.status;
    };
    expect(await list()).toEqual({ read: [], delivered: [], sent: ['omar', 'lena'] });

    await act(omar, 'post', '/read', { seq: 2 }).expect(200);
    const l = await chat.connect(lena.token);
    expect(only(p, 'receipt:updated')).toEqual([]);
    l.socket.emit('receipt:delivered', { id, seq: 2 });
    await expect
      .poll(() => only(p, 'receipt:updated'))
      .toEqual([{ id, deliveredSeq: 2, readSeq: 0 }]);
    expect(await list()).toEqual({ read: ['omar'], delivered: ['lena'], sent: [] });

    await act(lena, 'post', '/read', { seq: 2 }).expect(200);
    await expect
      .poll(() => only(p, 'receipt:updated').at(-1))
      .toEqual({ id, deliveredSeq: 2, readSeq: 2 });

    // Joined later, so this message was never for them.
    await act(priya, 'post', '/members', { userIds: [sam.id] });
    expect((await list()).sent).toEqual([]);
    expect(await list(omar)).toBe(403);
    expect(await list(priya, (await history(priya))[0].id)).toBe(403);
    expect(await list(priya, 'f'.repeat(24))).toBe(404);
  });
});
