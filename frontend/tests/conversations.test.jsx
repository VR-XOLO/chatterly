import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { sessionEnded, sessionStarted } from '../src/features/auth/sessionSlice.js';
import {
  conversationsReceived,
  selectConversation,
} from '../src/features/conversations/conversationsSlice.js';
import { formatListTime } from '../src/lib/format.js';
import { jsonResponse, mockFetch, renderApp } from './helpers.jsx';

const me = { id: 'me', name: 'Priya Nair', username: 'priya', avatarUrl: null, about: '' };
const omar = { id: 'omar', name: 'Omar Haddad', username: 'omar', avatarUrl: null, about: '' };
const chat = (fields) => ({
  id: 'c1',
  type: 'direct',
  person: omar,
  status: 'accepted',
  isRequester: true,
  lastSeq: 1,
  lastReadSeq: 1,
  lastDeliveredSeq: 2,
  deliveredSeq: 0,
  readSeq: 0,
  presence: null,
  lastMessage: { seq: 1, senderId: 'omar', text: 'Hello', createdAt: '2026-01-01T10:00:00.000Z' },
  lastMessageAt: '2026-01-01T10:00:00.000Z',
  updatedAt: '2026-01-01T10:00:00.000Z',
  ...fields,
});
const ok = (data) => jsonResponse({ success: true, data });
const signedIn = (store) => store.dispatch(sessionStarted({ user: me, accessToken: 't' }));

/** Answers list requests from the given lists, and everything else from the handlers. */
function serve({ chats = [], requests = [], ...handlers }) {
  return mockFetch(async (request) => {
    const url = new URL(request.url);
    const path = url.pathname.replace('/api/', '');
    if (path === 'conversations') {
      const isRequests = url.searchParams.get('filter') === 'requests';
      return ok({ conversations: isRequests ? requests : chats, nextCursor: null });
    }
    if (path.endsWith('/messages')) return ok({ messages: [], hasOlder: false });
    const handler = handlers[`${request.method} ${path}`];
    if (!handler) throw new Error(`Unexpected ${request.method} ${path}`);
    return handler(request);
  });
}

describe('conversations', () => {
  it('update live, move to the top, and ignore older data', async () => {
    const other = chat({ id: 'c2', person: { ...omar, name: 'Sam Lee' } });
    serve({ chats: [chat({ lastMessageAt: '2026-01-01T11:00:00.000Z' }), other] });
    const { store } = renderApp('/chats', signedIn);
    const names = () =>
      screen
        .getAllByRole('listitem')
        .filter((row) => within(row).queryByRole('link'))
        .map((row) => (row.textContent.includes('Sam Lee') ? 'Sam' : 'Omar'));
    await screen.findByText('Sam Lee');
    expect(names()).toEqual(['Omar', 'Sam']);

    const newer = {
      lastMessageAt: '2026-01-02T00:00:00.000Z',
      updatedAt: '2026-01-02T00:00:00.000Z',
    };
    act(() => store.dispatch(conversationsReceived([{ ...other, ...newer, lastSeq: 4 }])));
    expect(names()).toEqual(['Sam', 'Omar']);
    act(() => store.dispatch(conversationsReceived([other])));
    expect(selectConversation(store.getState(), 'c2').lastSeq).toBe(4);

    act(() => store.dispatch(sessionEnded()));
    expect(store.getState().conversations.ids).toEqual([]);
  });
});

describe('finding a chat', () => {
  const sam = chat({
    id: 'c2',
    person: { ...omar, name: 'Sam Lee', username: 'slee' },
    lastSeq: 3,
  });
  const trip = chat({ id: 'g1', type: 'group', person: undefined, name: 'Trip', avatarUrl: null });
  const row = (name) => screen.queryByRole('link', { name: new RegExp(name) });

  it('searches names and usernames, and filters', async () => {
    serve({ chats: [chat(), sam, trip] });
    renderApp('/chats', signedIn);
    await screen.findByText('Sam Lee');
    const field = screen.getByRole('searchbox', { name: 'Search chats' });

    await userEvent.type(field, 'SLEE');
    expect(row('Sam Lee')).toBeInTheDocument();
    expect(row('Omar Haddad')).toBeNull();
    await userEvent.type(field, 'x');
    expect(screen.getByText('No chats match.')).toBeInTheDocument();
    await userEvent.clear(field);

    await userEvent.click(screen.getByRole('button', { name: 'Unread' }));
    expect(row('Sam Lee')).toBeInTheDocument();
    expect(row('Trip')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Groups' }));
    expect(row('Trip')).toBeInTheDocument();
    expect(row('Sam Lee')).toBeNull();
  });

  it('also looks through chats that were not loaded yet', async () => {
    mockFetch(async (request) => {
      const url = new URL(request.url);
      if (url.searchParams.get('filter') === 'requests' || !url.pathname.endsWith('/conversations'))
        return ok({ conversations: [], nextCursor: null });
      return url.searchParams.get('cursor')
        ? ok({ conversations: [sam], nextCursor: null })
        : ok({ conversations: [chat()], nextCursor: 'older' });
    });
    renderApp('/chats', signedIn);
    await screen.findByText('Omar Haddad');
    expect(row('Sam Lee')).toBeNull();
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search chats' }), 'sam');
    expect(await screen.findByText('Sam Lee')).toBeInTheDocument();
  });
});

describe('requests', () => {
  const pending = chat({ status: 'pending', isRequester: false, lastReadSeq: 0 });

  it('are counted, and become a chat when accepted', async () => {
    serve({
      requests: [pending],
      'GET conversations/c1': () => ok({ conversation: pending }),
      'POST conversations/c1/accept': () =>
        ok({ conversation: { ...pending, status: 'accepted' } }),
    });
    const { router } = renderApp('/requests/c1', signedIn);
    expect(await screen.findByRole('link', { name: /^1 ?Requests$/ })).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: 'Accept' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/chats/c1'));
    expect(screen.getByRole('link', { name: 'Requests' })).toBeInTheDocument();
  });

  it('disappear when declined', async () => {
    serve({
      requests: [pending],
      'GET conversations/c1': () => ok({ conversation: pending }),
      'POST conversations/c1/decline': () => ok({}),
    });
    const { router } = renderApp('/requests/c1', signedIn);
    await userEvent.click(await screen.findByRole('button', { name: 'Decline' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/requests'));
    expect(await screen.findByText(/^No requests/)).toBeInTheDocument();
  });
});

describe('new chat', () => {
  const found = {
    'GET users/search': () => ok({ users: [omar, { ...omar, id: 'o2', name: 'Omarion' }] }),
  };
  const open = async (handlers) => {
    serve({ ...found, ...handlers });
    const app = renderApp('/chats', signedIn);
    await userEvent.click(screen.getByRole('button', { name: 'New chat' }));
    await userEvent.type(screen.getByRole('combobox'), 'oma');
    await screen.findByRole('option', { name: /Omarion/ });
    return app;
  };

  it('works by keyboard, and retries with the same id after a failure', async () => {
    const sent = [];
    const { router } = await open({
      'GET conversations/direct/o2': () => ok({ conversation: null }),
      'POST conversations/direct': async (request) => {
        sent.push(await request.json());
        if (sent.length === 1) return new Response('', { status: 502 });
        return ok({ conversation: chat({ status: 'pending' }) });
      },
      'GET conversations/c1': () => ok({ conversation: chat({ status: 'pending' }) }),
    });
    await userEvent.keyboard('{ArrowDown}{Enter}');
    await userEvent.type(await screen.findByLabelText('First message'), 'Hi there');
    await userEvent.click(screen.getByRole('button', { name: 'Send request' }));
    expect(await screen.findByText(/server is not answering/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Send request' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/chats/c1'));
    expect(sent[0]).toMatchObject({ userId: 'o2', text: 'Hi there' });
    expect(sent[1]).toEqual(sent[0]);
    expect(await screen.findByText(/^Request sent/)).toBeInTheDocument();
  });

  it('opens the chat that already exists', async () => {
    const { router } = await open({
      'GET conversations/direct/omar': () => ok({ conversation: chat() }),
      'GET conversations/c1': () => ok({ conversation: chat() }),
    });
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(router.state.location.pathname).toBe('/chats/c1'));
  });
});

describe('formatListTime', () => {
  const now = new Date(2026, 5, 17, 12);
  it.each([
    [new Date(2026, 5, 17, 9, 5), /9:05/],
    [new Date(2026, 5, 16, 23), /^Tue/],
    [new Date(2026, 5, 10), /10/],
    [new Date(2025, 5, 10), /2025/],
  ])('formats %s', (value, expected) => {
    expect(formatListTime(value, now)).toMatch(expected);
  });
});
