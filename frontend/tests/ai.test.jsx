import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { sessionStarted } from '../src/features/auth/sessionSlice.js';
import { conversationsReceived } from '../src/features/conversations/conversationsSlice.js';
import { systemText } from '../src/features/groups/systemText.js';
import { jsonResponse, mockFetch, renderApp } from './helpers.jsx';

const at = '2026-01-01T10:00:00.000Z';
const person = (id, name) => ({ id, name, username: id, avatarUrl: null, about: '' });
const me = person('me', 'Priya Nair');
const omar = person('omar', 'Omar Haddad');
const direct = {
  id: 'c1',
  type: 'direct',
  person: omar,
  presence: null,
  status: 'accepted',
  isRequester: true,
  isAiOn: false,
  lastSeq: 1,
  lastReadSeq: 1,
  lastDeliveredSeq: 1,
  deliveredSeq: 1,
  readSeq: 1,
  lastMessage: null,
  lastMessageAt: at,
  updatedAt: at,
};
const group = {
  ...direct,
  ...{ type: 'group', person: null, name: 'Trip', description: '', avatarUrl: null },
  ...{ memberCount: 2, role: 'admin' },
};
const ok = (data) => jsonResponse({ success: true, data });

let server;
beforeEach(() => {
  server = {
    chat: direct,
    info: { isAvailable: true, isPaidTier: false, leftToday: 30 },
    sent: [],
    fail: false,
  };
  mockFetch(async (request) => {
    const path = new URL(request.url).pathname.replace('/api/', '');
    if (path === 'conversations/c1/ai') {
      const { isOn } = await request.json();
      server.sent.push(isOn);
      if (server.fail) {
        const error = { code: 'ADMINS_ONLY', message: 'Only admins of this group can do this' };
        return jsonResponse({ success: false, error }, 403);
      }
      return ok({ conversation: { ...server.chat, isAiOn: isOn, lastSeq: 2 } });
    }
    if (path === 'ai') return ok(server.info);
    if (path === 'conversations') return ok({ conversations: [server.chat], nextCursor: null });
    if (path.endsWith('/members')) return ok({ members: [], former: [] });
    if (path.endsWith('/shared')) return ok({ items: [], nextBefore: null });
    if (path.endsWith('/messages')) return ok({ messages: [], hasOlder: false });
    return ok({ conversation: server.chat, lastReadSeq: 1 });
  });
});
const open = () =>
  renderApp('/chats/c1/info', (store) =>
    store.dispatch(sessionStarted({ user: me, accessToken: 't' })),
  );
const openDialog = async () => {
  await userEvent.click(await screen.findByRole('button', { name: 'Turn on AI' }));
  return screen.getByRole('dialog', { name: 'Turn on AI in this chat?' });
};

describe('the AI switch', () => {
  it('explains what is sent before it is turned on, and then says so', async () => {
    open();
    const dialog = await openDialog();
    expect(await within(dialog).findByText(/people at Google may read them/)).toBeVisible();
    expect(within(dialog).getByText(/Only messages written after/)).toBeVisible();
    expect(within(dialog).getByText(/Omar Haddad will see/)).toBeVisible();
    expect(server.sent).toEqual([]);

    await userEvent.click(within(dialog).getByRole('button', { name: 'Turn on AI' }));
    expect(await screen.findByRole('heading', { name: 'AI is on' })).toBeVisible();
    expect(screen.getByText('AI on')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Turn off AI' }));
    expect(await screen.findByRole('heading', { name: 'AI is off' })).toBeVisible();
    expect(server.sent).toEqual([true, false]);
  });

  it('says something else on the paid tier', async () => {
    server.info.isPaidTier = true;
    open();
    const dialog = await openDialog();
    expect(await within(dialog).findByText(/does not use them/)).toBeVisible();
    expect(within(dialog).queryByText(/may read them/)).toBeNull();
  });

  it('cannot be turned on without a key', async () => {
    server.info.isAvailable = false;
    open();
    const dialog = await openDialog();
    expect(await within(dialog).findByText('AI is not available on this server.')).toBeVisible();
    expect(within(dialog).getByRole('button', { name: 'Turn on AI' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('shows members the state, and only admins the button', async () => {
    server.chat = { ...group, role: 'member', isAiOn: true };
    const { store } = open();
    expect(await screen.findByText(/Only admins can change this/)).toBeVisible();
    expect(screen.queryByRole('button', { name: /AI/ })).toBeNull();
    // Another member's change arrives over the socket.
    const updatedAt = '2026-01-01T11:00:00.000Z';
    act(() =>
      store.dispatch(conversationsReceived([{ ...server.chat, isAiOn: false, updatedAt }])),
    );
    expect(screen.getByRole('heading', { name: 'AI is off' })).toBeVisible();
  });

  it('says why it could not be changed', async () => {
    server.chat = { ...group, isAiOn: true };
    server.fail = true;
    open();
    await userEvent.click(await screen.findByRole('button', { name: 'Turn off AI' }));
    expect(await screen.findByText('Only admins of this group can do this')).toBeVisible();
    await waitFor(() => expect(screen.getByRole('heading', { name: 'AI is on' })).toBeVisible());
  });

  it('is written into the chat', () => {
    const say = (senderId, event) =>
      systemText(
        { senderId, system: { event, userIds: [] } },
        { myId: 'me', nameOf: () => 'Omar' },
      );
    expect(say('omar', 'aiOn')).toBe('Omar turned on AI. It can read messages from here on');
    expect(say('me', 'aiOff')).toBe('You turned off AI. It cannot read messages from here on');
  });
});
