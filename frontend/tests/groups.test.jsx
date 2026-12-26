import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sessionStarted } from '../src/features/auth/sessionSlice.js';
import { systemText } from '../src/features/groups/systemText.js';
import { selectTypingText, typingStarted } from '../src/features/typing/typingSlice.js';
import { api } from '../src/lib/api.js';
import { jsonResponse, mockFetch, renderApp } from './helpers.jsx';

const at = (minute) => new Date(Date.UTC(2026, 0, 1, 10, minute)).toISOString();
const person = (id, name) => ({ id, name, username: id, avatarUrl: null, about: '' });
const me = person('me', 'Priya Nair');
const omar = person('omar', 'Omar Haddad');
const lena = person('lena', 'Lena Fischer');
const sam = person('sam', 'Sam Lee');
const message = (seq, senderId, fields) => ({
  id: `m${seq}`,
  conversationId: 'g1',
  seq,
  senderId,
  clientId: `client-${seq}`,
  type: 'text',
  text: `Message ${seq}`,
  createdAt: at(seq),
  updatedAt: at(seq),
  ...fields,
});
const created = message(1, 'me', {
  type: 'system',
  text: '',
  system: { event: 'created', userIds: [], name: 'Trip' },
});
const group = (fields) => ({
  id: 'g1',
  type: 'group',
  person: null,
  presence: null,
  name: 'Trip',
  description: 'June',
  avatarUrl: null,
  memberCount: 3,
  role: 'admin',
  status: 'accepted',
  isRequester: true,
  lastSeq: 4,
  lastReadSeq: 4,
  lastDeliveredSeq: 4,
  deliveredSeq: 4,
  readSeq: 0,
  lastMessage: { ...message(4, 'lena'), names: { lena: 'Lena Fischer' } },
  lastMessageAt: at(4),
  updatedAt: at(4),
  ...fields,
});
const ok = (data) => jsonResponse({ success: true, data });

let server;
beforeEach(() => {
  server = {
    list: [group()],
    members: [
      { ...me, role: 'admin' },
      { ...omar, role: 'member' },
      { ...lena, role: 'member' },
    ],
    calls: [],
    fail: null,
  };
  mockFetch(async (request) => {
    const path = new URL(request.url).pathname.replace('/api/', '');
    if (request.method !== 'GET') {
      const text = await request.text();
      server.calls.push([request.method, path, text ? JSON.parse(text) : null]);
      if (server.fail) return jsonResponse({ success: false, error: server.fail }, 409);
      return ok({ conversation: group() });
    }
    if (path === 'conversations') return ok({ conversations: server.list, nextCursor: null });
    if (path === 'conversations/contacts') return ok({ people: [lena, omar, sam] });
    if (path.endsWith('/members')) return ok({ members: server.members, former: [sam] });
    if (path.endsWith('/receipts')) return ok({ read: [omar], delivered: [lena], sent: [] });
    if (path.endsWith('/shared')) return ok({ items: [], nextBefore: null });
    if (path.endsWith('/messages')) {
      const messages = [created, message(2, 'sam'), message(3, 'me'), message(4, 'lena')];
      return ok({ messages, hasOlder: false });
    }
    return ok({ conversation: server.list[0] ?? group() });
  });
});
const open = (path = '/chats/g1') =>
  renderApp(path, (store) => store.dispatch(sessionStarted({ user: me, accessToken: 't' })));
const button = (name) => screen.getByRole('button', { name });
const changes = () => server.calls.filter(([, path]) => !path.endsWith('/read'));

describe('systemText', () => {
  const names = { omar: 'Omar', lena: 'Lena' };
  const say = (senderId, event, userIds = [], name) =>
    systemText(
      { senderId, system: { event, userIds, name } },
      { myId: 'me', nameOf: (id) => names[id] },
    );

  it.each([
    [say('me', 'created', [], 'Trip'), 'You created the group "Trip"'],
    [say('omar', 'added', ['lena', 'me']), 'Omar added you and Lena'],
    [say('me', 'removed', ['omar']), 'You removed Omar'],
    [say('omar', 'left'), 'Omar left'],
    [say('omar', 'promoted', ['me']), 'Omar made you an admin'],
    [say('omar', 'demoted', ['lena']), 'Omar removed Lena as admin'],
    [say('me', 'demoted', ['me']), 'You stepped down as admin'],
    [say('omar', 'inherited', ['me']), 'You are now an admin'],
    [say('omar', 'inherited', ['lena']), 'Lena is now an admin'],
    [say('omar', 'something new'), 'Omar changed the group'],
  ])('%s', (text, expected) => expect(text).toBe(expected));
});

describe('a group chat', () => {
  it('names senders, also former members, and writes out events', async () => {
    open();
    const list = await screen.findByRole('region', { name: 'Messages' });
    await within(list).findByText('Sam Lee');
    // jsdom has no layout, so the list counts as hidden there. The browser tests cover that.
    within(list).getByText('Lena Fischer');
    within(list).getByText('You created the group "Trip"');
    expect(screen.getByText('Lena Fischer: Message 4')).toBeVisible();
    expect(screen.getByRole('textbox', { name: 'Message to Trip' })).toBeVisible();
  });

  it('says who is typing', async () => {
    const { store } = open();
    const text = () => selectTypingText(store.getState(), 'g1');
    const start = ({ id: userId, name }) =>
      act(() => store.dispatch(typingStarted({ id: 'g1', userId, name })));
    start(omar);
    expect(text()).toBe('Omar Haddad is typing');
    start(lena);
    expect(text()).toBe('Omar Haddad and Lena Fischer are typing');
    start(sam);
    expect(text()).toBe('3 people are typing');
  });

  it('shows who has read a message', async () => {
    open();
    await userEvent.click(await screen.findByRole('button', { name: /message info/ }));
    const dialog = screen.getByRole('dialog', { name: 'Message info' });
    const section = async (title) =>
      (await within(dialog).findByRole('heading', { name: title })).parentElement;
    expect(await section('Read by')).toHaveTextContent('Omar Haddad');
    expect(await section('Delivered to')).toHaveTextContent('Lena Fischer');
    expect(within(dialog).queryByText('Not delivered yet')).toBeNull();
  });
});

describe('group info', () => {
  const manage = async (name, action) => {
    await userEvent.click(await screen.findByRole('button', { name: `Manage ${name}` }));
    await userEvent.click(screen.getByRole('menuitem', { name: action }));
  };

  it('lets admins manage members, after asking before a removal', async () => {
    open('/chats/g1/info');
    await manage('Omar Haddad', 'Make admin');
    await manage('Omar Haddad', 'Remove from group');
    expect(changes()).toEqual([['PATCH', 'conversations/g1/members/omar', { role: 'admin' }]]);
    await userEvent.click(button('Remove from group'));
    await waitFor(() =>
      expect(changes().at(-1)).toEqual(['DELETE', 'conversations/g1/members/omar', null]),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('adds people who are not in it yet', async () => {
    open('/chats/g1/info');
    await screen.findByRole('button', { name: 'Manage Omar Haddad' });
    await userEvent.click(button('Add members'));
    const boxes = await screen.findAllByRole('checkbox');
    expect(boxes).toHaveLength(1);
    await userEvent.click(boxes[0]);
    await userEvent.click(button('Add to group'));
    expect(changes()).toEqual([['POST', 'conversations/g1/members', { userIds: ['sam'] }]]);
  });

  it('shows members no admin actions', async () => {
    server.list = [group({ role: 'member' })];
    open('/chats/g1/info');
    await screen.findByText('Priya Nair (you)');
    expect(screen.queryByRole('button', { name: /Manage/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Add members|Edit|photo/ })).toBeNull();
    expect(button('Leave group')).toBeVisible();
  });

  it('shows why something was refused', async () => {
    server.fail = { code: 'LAST_ADMIN', message: 'Make someone else an admin first' };
    open('/chats/g1/info');
    await manage('Priya Nair', 'Remove as admin');
    expect(await screen.findByText('Make someone else an admin first')).toBeVisible();
  });

  it('leaves the group and goes back to the list', async () => {
    const { store, router } = open('/chats/g1/info');
    await screen.findByText('Priya Nair (you)');
    await userEvent.click(button('Leave group'));
    server.list = [];
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Leave group' }),
    );
    await waitFor(() => expect(router.state.location.pathname).toBe('/chats'));
    expect(store.getState().conversations.ids).toEqual([]);
  });
});

it('creates a group from picked people and a name', async () => {
  const { router } = open('/chats');
  await userEvent.click(button('New chat'));
  await userEvent.click(button('New group'));
  await userEvent.type(await screen.findByLabelText('Find someone you chat with'), 'ma');
  expect(screen.getAllByRole('checkbox')).toHaveLength(1);
  await userEvent.click(screen.getByRole('checkbox', { name: /Omar/ }));
  await userEvent.click(button('Next'));
  await userEvent.click(button('Create group'));
  expect(screen.getByText('Give the group a name')).toBeVisible();
  await userEvent.type(screen.getByLabelText('Group name'), 'Trip');
  await userEvent.click(button('Create group'));
  await waitFor(() => expect(router.state.location.pathname).toBe('/chats/g1'));
  expect(changes()).toEqual([
    [
      'POST',
      'conversations/group',
      { name: 'Trip', memberIds: ['omar'], clientId: expect.any(String) },
    ],
  ]);
});

it('drops chats that ended while this browser was away', async () => {
  const other = group({ id: 'g2', name: 'Work', lastMessageAt: at(2), updatedAt: at(2) });
  server.list = [group(), other];
  const { store } = open('/chats');
  await screen.findByText('Work');
  server.list = [group()];
  act(() => store.dispatch(api.util.invalidateTags(['Conversations'])));
  await waitFor(() => expect(screen.queryByText('Work')).toBeNull());
  expect(screen.getByText('Trip')).toBeVisible();
  vi.restoreAllMocks();
});
