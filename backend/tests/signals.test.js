import { setTimeout as wait } from 'node:timers/promises';
import mongoose from 'mongoose';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { startChatServer } from './chatServer.js';
import { connectTestDatabase, dropTestDatabase } from './helpers.js';

const GRACE_MS = 200;
let chat;
let priya;
let omar;
let id;

const only = ({ events }, name) => events.filter(([n]) => n === name).map(([, payload]) => payload);
const onlineStates = (connection) =>
  only(connection, 'presence:updated').map(({ presence }) => presence.isOnline);

beforeAll(connectTestDatabase);
afterAll(dropTestDatabase);
beforeEach(async () => {
  chat = await startChatServer({ offlineAfterMs: GRACE_MS });
  [priya, omar] = await Promise.all([chat.register('priya'), chat.register('omar')]);
  id = (await priya.write(omar, 'First')).body.data.conversation.id;
});
afterEach(() => chat.stop());

const accept = () => omar.send('post', `conversations/${id}/accept`).expect(200);

describe('presence', () => {
  beforeEach(accept);

  it('covers several tabs, and saves when the last one closed', async () => {
    const p = await chat.connect(priya.token);
    const [tab1, tab2] = [await chat.connect(omar.token), await chat.connect(omar.token)];
    await expect.poll(() => onlineStates(p)).toEqual([true]);
    expect((await priya.list())[0].presence.isOnline).toBe(true);

    tab1.socket.close();
    await wait(GRACE_MS * 2);
    expect(onlineStates(p)).toEqual([true]);

    const closedAt = Date.now();
    tab2.socket.close();
    await expect.poll(() => onlineStates(p)).toEqual([true, false]);
    const { presence } = (await priya.list())[0];
    expect(presence.isOnline).toBe(false);
    // The moment of leaving, not the end of the grace period.
    expect(Math.abs(new Date(presence.since) - closedAt)).toBeLessThan(GRACE_MS / 2);
  });

  it('does not change during a refresh', async () => {
    const p = await chat.connect(priya.token);
    const before = await chat.connect(omar.token);
    await expect.poll(() => onlineStates(p)).toEqual([true]);
    before.socket.close();
    await wait(GRACE_MS / 4);
    await chat.connect(omar.token);
    await wait(GRACE_MS * 2);
    expect(onlineStates(p)).toEqual([true]);
  });

  it('is saved for everyone when the server stops', async () => {
    await chat.connect(omar.token);
    await expect.poll(async () => (await priya.list())[0].presence.isOnline).toBe(true);
    await mongoose.connection
      .collection('users')
      .updateOne({ username: 'omar' }, { $set: { lastSeenAt: null } });
    await chat.realtime.close();
    const user = await mongoose.connection.collection('users').findOne({ username: 'omar' });
    expect(Date.now() - user.lastSeenAt).toBeLessThan(1000);
  });
});

describe('before a request is accepted', () => {
  it('nobody learns who is online, what was read or who is typing', async () => {
    const p = await chat.connect(priya.token);
    const o = await chat.connect(omar.token);
    o.socket.emit('receipt:delivered', { id, seq: 1 });
    o.socket.emit('typing:start', { id });
    await omar.send('post', `conversations/${id}/read`, { seq: 1 }).expect(200);
    await wait(100);
    expect(p.names()).toEqual([]);
    expect((await priya.list())[0]).toMatchObject({ presence: null, deliveredSeq: 0, readSeq: 0 });
    expect((await omar.list('requests'))[0].presence).toBeNull();

    await accept();
    await expect.poll(() => only(p, 'request:accepted').length).toBe(1);
    expect(only(p, 'request:accepted')[0].conversation).toMatchObject({
      presence: { isOnline: true },
      readSeq: 1,
    });
  });
});

describe('receipts', () => {
  beforeEach(accept);

  it('go from delivered to read, and never back', async () => {
    await priya.say(id);
    const [p, o] = [await chat.connect(priya.token), await chat.connect(omar.token)];
    const receipts = () =>
      only(p, 'receipt:updated').map(({ deliveredSeq, readSeq }) => [deliveredSeq, readSeq]);

    o.socket.emit('receipt:delivered', { id, seq: 2 });
    await expect.poll(receipts).toEqual([[2, 0]]);
    await omar.send('post', `conversations/${id}/read`, { seq: 2 }).expect(200);
    await expect.poll(receipts).toHaveLength(2);
    expect(receipts()[1]).toEqual([2, 2]);

    // Late and repeated events, as another tab would send them.
    o.socket.emit('receipt:delivered', { id, seq: 1 });
    o.socket.emit('receipt:delivered', { id, seq: 2 });
    await omar.send('post', `conversations/${id}/read`, { seq: 1 }).expect(200);
    await wait(100);
    expect(receipts()).toHaveLength(2);
    expect((await priya.list())[0]).toMatchObject({ deliveredSeq: 2, readSeq: 2 });
    expect(only(o, 'receipt:updated')).toEqual([]);
  });

  it('cannot go past the newest message, and an answer counts as read', async () => {
    const o = await chat.connect(omar.token);
    o.socket.emit('receipt:delivered', { id, seq: 99 });
    await expect.poll(async () => (await priya.list())[0].deliveredSeq).toBe(1);
    await omar.say(id);
    expect((await priya.list())[0]).toMatchObject({ deliveredSeq: 2, readSeq: 2 });
  });

  it('ignore outsiders and nonsense', async () => {
    const sam = await chat.connect((await chat.register('sam')).token);
    const p = await chat.connect(priya.token);
    sam.socket.emit('receipt:delivered', { id, seq: 1 });
    sam.socket.emit('typing:start', { id });
    sam.socket.emit('typing:stop', { id });
    sam.socket.emit('receipt:delivered', null);
    sam.socket.emit('typing:start', { id: { $ne: null } });
    await wait(100);
    expect(p.names()).toEqual([]);
    expect(sam.socket.connected).toBe(true);
    expect((await priya.list())[0].deliveredSeq).toBe(0);
  });
});

describe('typing', () => {
  beforeEach(accept);

  it('reaches the other person only, throttled', async () => {
    const p = await chat.connect(priya.token);
    const [tab, otherTab] = [await chat.connect(omar.token), await chat.connect(omar.token)];
    const typing = ({ names }) => names().filter((name) => name.startsWith('typing'));
    for (let i = 0; i < 5; i += 1) tab.socket.emit('typing:start', { id });
    await expect.poll(() => typing(p)).toEqual(['typing:start']);
    expect(only(p, 'typing:start')).toEqual([{ id, userId: omar.id, name: 'omar' }]);
    tab.socket.emit('typing:stop', { id });
    tab.socket.emit('typing:stop', { id });
    await expect.poll(() => typing(p)).toEqual(['typing:start', 'typing:stop']);
    expect(typing(otherTab)).toEqual([]);
  });

  it('never ends with "start" when both arrive together, and stops on disconnect', async () => {
    const p = await chat.connect(priya.token);
    const o = await chat.connect(omar.token);
    o.socket.emit('typing:start', { id });
    o.socket.emit('typing:stop', { id });
    await wait(100);
    const stops = only(p, 'typing:stop').length;
    expect(only(p, 'typing:start')).toHaveLength(stops);

    o.socket.emit('typing:start', { id });
    // Being online is news too, and can arrive in between.
    await expect.poll(() => only(p, 'typing:start').length).toBe(stops + 1);
    o.socket.close();
    await expect.poll(() => only(p, 'typing:stop').length).toBe(stops + 1);
  });
});
