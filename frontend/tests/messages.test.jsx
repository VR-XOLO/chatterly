import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sessionEnded, sessionStarted } from '../src/features/auth/sessionSlice.js';
import {
  conversationsReceived,
  positionsRaised,
} from '../src/features/conversations/conversationsSlice.js';
import { lastWithoutGap, restoreConnection } from '../src/features/messages/messageActions.js';
import { messagesActions } from '../src/features/messages/messagesSlice.js';
import { buildRows } from '../src/features/messages/rows.js';
import { formatDay } from '../src/lib/format.js';
import { linkify } from '../src/lib/linkify.js';
import { jsonResponse, mockFetch, renderApp } from './helpers.jsx';

const me = { id: 'me', name: 'Priya Nair', username: 'priya', avatarUrl: null, about: '' };
const omar = { id: 'omar', name: 'Omar Haddad', username: 'omar', avatarUrl: null, about: '' };
const at = (minute) => new Date(Date.UTC(2026, 0, 1, 10, minute)).toISOString();
const message = (seq, fields) => ({
  id: `m${seq}`,
  conversationId: 'c1',
  seq,
  senderId: 'omar',
  clientId: `client-${seq}`,
  type: 'text',
  text: `Message ${seq}`,
  createdAt: at(seq),
  updatedAt: at(seq),
  ...fields,
});
const conversation = (fields) => ({
  id: 'c1',
  type: 'direct',
  person: omar,
  status: 'accepted',
  isRequester: true,
  lastSeq: 2,
  lastReadSeq: 2,
  lastDeliveredSeq: 2,
  deliveredSeq: 0,
  readSeq: 0,
  presence: null,
  lastMessage: { seq: 2, senderId: 'omar', text: 'Message 2', createdAt: at(2) },
  lastMessageAt: at(2),
  updatedAt: at(2),
  ...fields,
});
const ok = (data) => jsonResponse({ success: true, data });
const down = () => new Response('', { status: 502 });

/** A small stand-in for the API. Tests change "server" to decide what it answers. */
let server;
beforeEach(() => {
  vi.spyOn(document, 'hasFocus').mockReturnValue(true);
  server = {
    chat: conversation(),
    page: { messages: [message(1), message(2)], hasOlder: false },
    missed: { messages: [], isComplete: true },
    queries: [],
    sent: [],
    reads: [],
    onSend: null,
  };
  let seq = 100;
  mockFetch(async (request) => {
    const url = new URL(request.url);
    const path = url.pathname.replace('/api/', '');
    if (path === 'conversations') return ok({ conversations: [server.chat], nextCursor: null });
    if (path === 'conversations/c1') return ok({ conversation: server.chat });
    if (path === 'conversations/c1/read') {
      server.reads.push((await request.json()).seq);
      return ok({});
    }
    if (request.method === 'GET') {
      server.queries.push(Object.fromEntries(url.searchParams));
      return ok(url.searchParams.has('after') ? server.missed : server.page);
    }
    const body = await request.json();
    server.sent.push(body);
    const answer = await server.onSend?.(body);
    if (answer) return answer;
    seq += 1;
    return ok({
      message: message(seq, { ...body, senderId: 'me' }),
      conversation: conversation({ lastSeq: seq, lastReadSeq: seq, updatedAt: at(seq) }),
    });
  });
});

async function open() {
  const app = renderApp('/chats/c1', (store) =>
    store.dispatch(sessionStarted({ user: me, accessToken: 't' })),
  );
  const field = await screen.findByRole('textbox', { name: 'Message to Omar Haddad' });
  await screen.findAllByText('Message 2');
  const receive = (...messages) =>
    act(() => app.store.dispatch(messagesActions.messagesReceived({ id: 'c1', messages })));
  const items = () => app.store.getState().messages.byConversation.c1.items.map((m) => m.seq);
  return { ...app, field, receive, items };
}

describe('sending', () => {
  it('shows the message at once and keeps the order', async () => {
    let answer;
    server.onSend = () => new Promise((resolve) => (answer = resolve));
    const { field } = await open();
    await userEvent.type(field, 'One{Enter}');
    await userEvent.type(field, 'Two{Shift>}{Enter}{/Shift}lines{Enter}');
    expect(screen.getByText('One')).toBeInTheDocument();
    expect(screen.getByText('Sending')).toBeInTheDocument();
    expect(field).toHaveValue('');
    // The second waits for the first.
    expect(server.sent.map((m) => m.text)).toEqual(['One']);

    server.onSend = null;
    await act(async () => answer());
    await waitFor(() => expect(screen.queryByText('Sending')).not.toBeInTheDocument());
    expect(server.sent.map((m) => m.text)).toEqual(['One', 'Two\nlines']);
  });

  it('keeps failed messages and sends them again with the same id', async () => {
    server.onSend = down;
    const { field } = await open();
    await userEvent.type(field, 'Hello{Enter}');
    await userEvent.click(await screen.findByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Not sent')).toBeInTheDocument();
    server.onSend = null;
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(screen.queryByText('Not sent')).not.toBeInTheDocument());
    expect(server.sent).toHaveLength(3);
    expect(new Set(server.sent.map((m) => m.clientId)).size).toBe(1);
    expect(screen.getAllByText('Hello')).toHaveLength(1);
  });

  it('can remove a failed message', async () => {
    server.onSend = down;
    const { field } = await open();
    await userEvent.type(field, 'Oops{Enter}');
    await userEvent.click(await screen.findByRole('button', { name: 'Remove' }));
    expect(screen.queryByText('Oops')).not.toBeInTheDocument();
  });

  it('shows a message once when the live update beats the answer', async () => {
    let answer;
    server.onSend = () => new Promise((resolve) => (answer = resolve));
    const { field, receive } = await open();
    await userEvent.type(field, 'Quick{Enter}');
    const stored = message(3, { senderId: 'me', text: 'Quick', clientId: server.sent[0].clientId });
    receive(stored);
    expect(await screen.findAllByText('Quick')).toHaveLength(1);
    await act(async () =>
      answer(ok({ message: stored, conversation: conversation({ lastSeq: 3, lastReadSeq: 3 }) })),
    );
    expect(screen.getAllByText('Quick')).toHaveLength(1);
  });

  it('keeps a draft per chat and refuses very long text', async () => {
    const { field, router, store } = await open();
    await userEvent.type(field, 'Half a tho');
    await act(() => router.navigate('/settings'));
    await act(() => router.navigate('/chats/c1'));
    const again = await screen.findByRole('textbox', { name: /^Message to/ });
    expect(again).toHaveValue('Half a tho');

    act(() => store.dispatch(messagesActions.draftChanged({ id: 'c1', text: 'a'.repeat(4002) })));
    expect(screen.getByText(/^2 characters too long/)).toBeInTheDocument();
    await userEvent.type(again, '{Enter}');
    expect(server.sent).toEqual([]);
  });
});

describe('after a lost connection', () => {
  it('fetches from the first gap and sends what waited', async () => {
    server.onSend = down;
    const { store, field, receive, items } = await open();
    await userEvent.type(field, 'Written offline{Enter}');
    await screen.findByText('Not sent');

    // Message 5 arrives live before 3 and 4 were fetched.
    receive(message(5));
    server.onSend = null;
    server.missed = { messages: [message(3), message(4), message(5)], isComplete: true };
    await act(() => store.dispatch(restoreConnection()));

    expect(server.queries.at(-1)).toEqual({ after: '2', changedSince: at(5) });
    expect(items()).toEqual([1, 2, 3, 4, 5, 101]);
    expect(screen.queryByText('Not sent')).not.toBeInTheDocument();
  });

  it('starts over with the newest page when too much was missed', async () => {
    const { store, items } = await open();
    server.missed = { messages: [], isComplete: false };
    server.page = { messages: [message(400), message(401)], hasOlder: true };
    await act(() => store.dispatch(restoreConnection()));
    expect(items()).toEqual([400, 401]);
  });

  it('applies changes, but never an older version', async () => {
    const { receive } = await open();
    receive(message(1, { text: 'Edited', updatedAt: at(30) }));
    receive(message(1));
    expect(await screen.findByText('Edited')).toBeInTheDocument();
  });

  it('forgets everything on sign-out, also when an answer comes late', async () => {
    const { store, receive } = await open();
    act(() => store.dispatch(sessionEnded()));
    receive(message(3));
    expect(store.getState().messages).toEqual({
      activeId: null,
      byConversation: {},
      drafts: {},
      composing: {},
    });
  });
});

describe('unread messages', () => {
  it('are marked as read when seen, and stay marked with a divider', async () => {
    server.chat = conversation({ lastReadSeq: 1 });
    await open();
    expect(await screen.findByText('New messages')).toBeInTheDocument();
    await waitFor(() => expect(server.reads).toEqual([2]));
    await waitFor(() => expect(document.title).toBe('Omar Haddad, Chatterly'));
  });

  it('count while the window is in the background', async () => {
    const { store, receive } = await open();
    document.hasFocus.mockReturnValue(false);
    act(() => window.dispatchEvent(new Event('blur')));
    receive(message(3));
    const later = { lastSeq: 3, updatedAt: at(3) };
    act(() => store.dispatch(conversationsReceived([conversation(later)])));
    await waitFor(() => expect(document.title).toBe('(1) Omar Haddad, Chatterly'));
    expect(server.reads).toEqual([]);

    document.hasFocus.mockReturnValue(true);
    act(() => window.dispatchEvent(new Event('focus')));
    await waitFor(() => expect(server.reads).toEqual([3]));

    // A late update with an old read position does not bring the number back.
    act(() => store.dispatch(conversationsReceived([conversation(later)])));
    act(() => store.dispatch(positionsRaised({ id: 'c1', lastReadSeq: 1 })));
    expect(document.title).toBe('Omar Haddad, Chatterly');
  });
});

describe('buildRows', () => {
  it('groups by sender, time and day', () => {
    const items = [
      message(1),
      message(2),
      message(3, { senderId: 'me' }),
      message(4, { senderId: 'me', createdAt: at(20) }),
      message(5, { senderId: 'me', createdAt: '2026-01-05T10:00:00.000Z' }),
    ];
    const options = { items, outbox: [], myId: 'me', readUpTo: 1 };
    const rows = buildRows({ ...options, hasOlder: false });
    expect(rows.map((row) => row.isGroupEnd)).toEqual([false, true, true, true, true]);
    expect(rows.map((row) => row.isNewDay)).toEqual([true, false, false, false, true]);
    expect(buildRows({ ...options, hasOlder: true })[0].isNewDay).toBe(false);
    expect(rows.map((row) => row.isFirstUnread)).toEqual([false, true, false, false, false]);
  });
});

it('finds the last message before a gap', () => {
  expect(lastWithoutGap([message(4), message(5), message(8)])).toBe(5);
  expect(lastWithoutGap([message(4), message(5)])).toBe(5);
  expect(lastWithoutGap([message(4)])).toBe(4);
});

describe('linkify', () => {
  it.each([
    ['no link', ['no link']],
    ['see https://a.com/x?y=1.', ['see ', { url: 'https://a.com/x?y=1' }, '.']],
    ['(https://a.com)', ['(', { url: 'https://a.com' }, ')']],
    ['https://en.org/wiki/A_(b)', [{ url: 'https://en.org/wiki/A_(b)' }]],
    ['javascript:alert(1)', ['javascript:alert(1)']],
    ['http://a.com\nhttp://b.com', [{ url: 'http://a.com' }, '\n', { url: 'http://b.com' }]],
  ])('splits %j', (text, parts) => {
    expect(linkify(text)).toEqual(parts);
  });
});

describe('formatDay', () => {
  const now = new Date(2026, 5, 17, 1);
  it.each([
    [new Date(2026, 5, 17), /^Today$/],
    [new Date(2026, 5, 16, 23), /^Yesterday$/],
    [new Date(2026, 5, 10), /Wednesday/],
    [new Date(2025, 5, 10), /2025/],
  ])('formats %s', (value, expected) => {
    expect(formatDay(value, now)).toMatch(expected);
  });
});
