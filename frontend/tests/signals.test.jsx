import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sessionStarted } from '../src/features/auth/sessionSlice.js';
import { connectionLost } from '../src/features/connection/connectionSlice.js';
import {
  conversationsReceived,
  positionsRaised,
  presenceUpdated,
  selectConversation,
} from '../src/features/conversations/conversationsSlice.js';
import { formatLastSeen } from '../src/lib/format.js';
import { jsonResponse, mockFetch, renderApp } from './helpers.jsx';

// A stand-in for the connection. Tests let the server "say" things and read what was sent.
const { fake } = vi.hoisted(() => ({
  fake: { handlers: {}, sent: [], connected: true, say: null },
}));
vi.mock('socket.io-client', () => ({
  io: () => ({
    get connected() {
      return fake.connected;
    },
    on: (event, handler) => (fake.handlers[event] = handler),
    emit: (event, payload) => fake.sent.push([event, payload]),
    connect: () => {},
    disconnect: () => {},
  }),
}));
const { followSocket } = await import('../src/lib/socket.js');

const at = (minute) => new Date(Date.UTC(2026, 0, 1, 10, minute)).toISOString();
const me = { id: 'me', name: 'Priya Nair', username: 'priya', avatarUrl: null, about: '' };
const omar = { id: 'omar', name: 'Omar Haddad', username: 'omar', avatarUrl: null, about: '' };
const mine = {
  id: 'm1',
  conversationId: 'c1',
  seq: 1,
  senderId: 'me',
  clientId: 'client-1',
  text: 'Hello',
  createdAt: at(1),
  updatedAt: at(1),
};
const chat = (fields) => ({
  id: 'c1',
  type: 'direct',
  person: omar,
  presence: { isOnline: false, since: null },
  status: 'accepted',
  isRequester: true,
  lastSeq: 1,
  lastReadSeq: 1,
  lastDeliveredSeq: 1,
  deliveredSeq: 0,
  readSeq: 0,
  lastMessage: mine,
  lastMessageAt: at(1),
  updatedAt: at(1),
  ...fields,
});

const ok = (data) => jsonResponse({ success: true, data });
async function open() {
  mockFetch(async (request) => {
    const path = new URL(request.url).pathname;
    if (request.method === 'POST' && path.endsWith('/messages')) {
      const message = { ...mine, ...(await request.json()), id: 'm2', seq: 2 };
      return ok({ message, conversation: chat({ lastSeq: 2, lastReadSeq: 2 }) });
    }
    if (path.endsWith('/messages')) return ok({ messages: [mine], hasOlder: false });
    return ok({ conversation: chat(), conversations: [chat()], nextCursor: null });
  });
  const app = renderApp('/chats/c1', (store) => {
    followSocket(store);
    store.dispatch(sessionStarted({ user: me, accessToken: 't' }));
  });
  await screen.findByRole('textbox', { name: /^Message to/ });
  await screen.findAllByText('Hello');
  return app;
}
const say = (event, payload) => act(() => fake.handlers[event](payload));
const typing = () => fake.sent.filter(([event]) => event.startsWith('typing')).map(([e]) => e);
const header = () => screen.getByRole('heading', { name: 'Omar Haddad' }).closest('header');

beforeEach(() => Object.assign(fake, { handlers: {}, sent: [], connected: true }));

describe('receipts', () => {
  it('go from sent to delivered to read, and never back', async () => {
    await open();
    // Once in the chat list and once below the message.
    expect(screen.getAllByText('Sent')).toHaveLength(2);
    say('receipt:updated', { id: 'c1', deliveredSeq: 1, readSeq: 0 });
    expect(screen.getAllByText('Delivered')).toHaveLength(2);
    say('receipt:updated', { id: 'c1', deliveredSeq: 1, readSeq: 1 });
    expect(screen.getAllByText('Read')).toHaveLength(2);
    say('receipt:updated', { id: 'c1', deliveredSeq: 1, readSeq: 0 });
    say('conversation:updated', { conversation: chat() });
    expect(screen.getAllByText('Read')).toHaveLength(2);
  });

  it('are confirmed once for each arrival, and again after reconnecting', async () => {
    const { store } = await open();
    const confirmed = () => fake.sent.filter(([event]) => event === 'receipt:delivered');
    expect(confirmed()).toEqual([]);
    const arrived = chat({ lastSeq: 2, updatedAt: at(2) });
    say('conversation:updated', { conversation: arrived });
    say('conversation:updated', { conversation: arrived });
    expect(confirmed()).toEqual([['receipt:delivered', { id: 'c1', seq: 2 }]]);

    act(() => fake.handlers.ready());
    act(() => store.dispatch(conversationsReceived([arrived])));
    expect(confirmed()).toHaveLength(2);
  });

  it('are not confirmed for a request', async () => {
    await open();
    const request = chat({ id: 'c2', status: 'pending', isRequester: false, lastDeliveredSeq: 0 });
    say('request:new', { conversation: request });
    expect(fake.sent).toEqual([]);
  });
});

describe('presence', () => {
  it('is written out, and hidden without a connection', async () => {
    const { store } = await open();
    expect(header()).toHaveTextContent('@omar');
    say('presence:updated', { userId: 'omar', presence: { isOnline: true, since: at(5) } });
    expect(header()).toHaveTextContent('online');
    act(() => store.dispatch(connectionLost()));
    expect(header()).toHaveTextContent('@omar');
  });

  it('ignores older states', async () => {
    const { store } = await open();
    const state = () => selectConversation(store.getState(), 'c1').presence;
    const now = { isOnline: false, since: at(9) };
    act(() => store.dispatch(presenceUpdated({ userId: 'omar', presence: now })));
    act(() =>
      store.dispatch(
        presenceUpdated({ userId: 'omar', presence: { isOnline: true, since: at(5) } }),
      ),
    );
    const late = chat({ presence: { isOnline: true, since: at(5) } });
    act(() => store.dispatch(conversationsReceived([late])));
    act(() => store.dispatch(positionsRaised({ id: 'unknown', readSeq: 1 })));
    expect(state()).toEqual(now);
    expect(header()).toHaveTextContent(/last seen/);
  });
});

describe('typing', () => {
  it('shows, and ends with a message, a stop or by itself', async () => {
    await open();
    say('presence:updated', { userId: 'omar', presence: { isOnline: true, since: at(5) } });
    const start = () => say('typing:start', { id: 'c1', userId: 'omar', name: 'Omar Haddad' });
    vi.useFakeTimers();
    start();
    expect(header()).toHaveTextContent('Omar Haddad is typing');
    expect(screen.getAllByText('Omar Haddad is typing')).toHaveLength(2);
    say('typing:stop', { id: 'c1', userId: 'omar' });
    expect(header()).toHaveTextContent('online');

    start();
    say('message:new', { message: { ...mine, seq: 2, senderId: 'omar', clientId: 'x' } });
    expect(header()).toHaveTextContent('online');

    start();
    act(() => vi.advanceTimersByTime(5_000));
    start();
    act(() => vi.advanceTimersByTime(5_000));
    expect(header()).toHaveTextContent('is typing');
    act(() => vi.advanceTimersByTime(1_000));
    expect(header()).toHaveTextContent('online');
  });

  it('is reported once while writing, and ended by clearing, sending or leaving', async () => {
    const { router } = await open();
    const field = screen.getByRole('textbox', { name: /^Message to/ });
    await userEvent.type(field, 'Hel');
    expect(typing()).toEqual(['typing:start']);
    await userEvent.clear(field);
    expect(typing()).toEqual(['typing:start', 'typing:stop']);
    await userEvent.type(field, 'Hi{Enter}');
    expect(typing()).toHaveLength(4);
    await userEvent.type(field, 'More');
    await act(() => router.navigate('/settings'));
    expect(typing()).toHaveLength(6);
    expect(typing().at(-1)).toBe('typing:stop');
  });
});

describe('formatLastSeen', () => {
  const now = new Date(2026, 5, 17, 12);
  it.each([
    [new Date(2026, 5, 17, 9, 5), /^today at .*9:05/],
    [new Date(2026, 5, 16, 23), /^yesterday at /],
    [new Date(2026, 5, 10), /10/],
    [new Date(2025, 5, 10), /2025/],
  ])('formats %s', (value, expected) => {
    expect(formatLastSeen(value, now)).toMatch(expected);
  });
});
