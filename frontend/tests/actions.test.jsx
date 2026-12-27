import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sessionStarted } from '../src/features/auth/sessionSlice.js';
import { messageChanged } from '../src/features/messages/messageActions.js';
import { messagesActions } from '../src/features/messages/messagesSlice.js';
import { jsonResponse, mockFetch, renderApp } from './helpers.jsx';

// The picker draws only what fits on the screen, and jsdom has no layout. E2E covers the full one.
vi.mock('../src/features/emoji/EmojiPicker.jsx', () => ({
  EmojiPicker: ({ onPick }) => (
    <button type="button" onClick={() => onPick('🚀')}>
      Rocket
    </button>
  ),
}));

const me = { id: 'me', name: 'Priya Nair', username: 'priya', avatarUrl: null, about: '' };
const omar = { id: 'omar', name: 'Omar Haddad', username: 'omar', avatarUrl: null, about: '' };
const sam = { id: 'sam', name: 'Sam Lee', username: 'sam', avatarUrl: null, about: '' };
const ago = (minutes) => new Date(Date.now() - minutes * 60_000).toISOString();
const message = (seq, fields) => ({
  id: `m${seq}`,
  conversationId: 'c1',
  seq,
  senderId: 'omar',
  clientId: `client-${seq}`,
  type: 'text',
  text: `Message ${seq}`,
  attachments: [],
  reactions: [],
  createdAt: ago(20 - seq),
  updatedAt: ago(20 - seq),
  ...fields,
});
const chat = (id, person) => ({
  id,
  type: 'direct',
  person,
  presence: null,
  status: 'accepted',
  isRequester: true,
  ...{ lastSeq: 8, lastReadSeq: 8, lastDeliveredSeq: 8, deliveredSeq: 0, readSeq: 0 },
  lastMessage: { seq: 8, senderId: 'me', text: 'x', attachments: [], createdAt: ago(1) },
  lastMessageAt: ago(1),
  updatedAt: ago(1),
});
const ok = (data) => jsonResponse({ success: true, data });

let calls;
let server;
beforeEach(() => {
  calls = [];
  server = {
    messages: [
      message(6, { text: 'Lunch at one?' }),
      message(7, { senderId: 'me', text: 'Sure' }),
      message(8, { senderId: 'me', text: 'See you' }),
    ],
    refuse: false,
  };
  const chats = [chat('c1', omar), chat('c2', sam)];
  mockFetch(async (request) => {
    const url = new URL(request.url ?? request);
    const path = url.pathname.replace('/api/', '');
    if (request.method !== 'GET' && !path.endsWith('/read')) {
      const text = await request.text();
      calls.push([request.method, path + url.search, text ? JSON.parse(text) : null]);
      if (server.refuse) {
        const error = { code: 'TOO_LATE', message: 'Messages can be edited for 15 minutes' };
        return jsonResponse({ success: false, error }, 403);
      }
      if (path.endsWith('/forward')) return ok({ conversations: [chats[1]] });
      if (path.startsWith('messages/')) {
        const [, id] = path.split('/');
        const known = server.messages.find((m) => m.id === id);
        const { text: edited = known.text, emoji } = calls.at(-1)[2] ?? {};
        const isGone = request.method === 'DELETE' && !path.endsWith('/reaction');
        return ok({
          message: {
            ...known,
            text: isGone ? '' : edited,
            updatedAt: ago(0),
            reactions: emoji ? [{ userId: 'me', emoji }] : [],
            ...(request.method === 'PATCH' && { editedAt: ago(0) }),
            ...(isGone && (url.search === '?for=me' ? { isHidden: true } : { deletedAt: ago(0) })),
          },
        });
      }
      const { text: words, clientId } = calls.at(-1)[2];
      return ok({
        message: message(9, { text: words, clientId, senderId: 'me' }),
        conversation: chats[0],
      });
    }
    if (path === 'conversations/c1/messages') {
      const before = url.searchParams.get('before');
      // The list would load older messages by itself, in the middle of other tests.
      if (!before) return ok({ messages: server.messages, hasOlder: server.hasOlder ?? false });
      const messages = [1, 2, 3, 4, 5].map((seq) => message(seq));
      return ok({ messages, hasOlder: false });
    }
    return ok({ conversation: chats[0], conversations: chats, nextCursor: null });
  });
});

async function open() {
  const app = renderApp('/chats/c1', (store) =>
    store.dispatch(sessionStarted({ user: me, accessToken: 't' })),
  );
  await screen.findByText('Lunch at one?');
  return app;
}
const field = () => screen.getByRole('textbox', { name: /^Message to/ });
/** jsdom does not lay out the list, so its content counts as hidden. */
const byRole = (role, name) => screen.getByRole(role, { name, hidden: true });
const openMenu = (text) => {
  fireEvent.contextMenu(screen.getByText(text), { clientX: 10, clientY: 10 });
  return within(byRole('menu', 'Message actions'));
};
const choose = async (text, item) => {
  const menu = openMenu(text);
  await userEvent.click(menu.getByRole('menuitem', { name: item, hidden: true }));
};
const itemsOf = (menu) =>
  menu.getAllByRole('menuitem', { hidden: true }).map((item) => item.textContent);

describe('the menu', () => {
  it('offers what fits the message', async () => {
    server.messages[1].createdAt = ago(16);
    await open();
    expect(itemsOf(openMenu('Lunch at one?'))).toEqual([
      'More reactions',
      'Reply',
      'Forward',
      'Copy text',
      'Delete',
    ]);
    expect(itemsOf(openMenu('See you'))).toContain('Edit');
    expect(itemsOf(openMenu('Sure'))).not.toContain('Edit');
  });

  it('opens on a long press, and lifting the finger opens nothing else', async () => {
    await open();
    // Not with fake timers. When jsdom starts an animation frame on one, it never runs another,
    // and the list stays empty in every later test.
    const hold = () => act(() => new Promise((resolve) => setTimeout(resolve, 600)));
    const bubble = screen.getByText('Lunch at one?');
    const down = { pointerType: 'touch', clientX: 5, clientY: 5 };
    fireEvent.pointerDown(bubble, down);
    fireEvent.pointerMove(bubble, { ...down, clientY: 40 });
    await hold();
    expect(screen.queryByRole('menu', { hidden: true })).toBeNull();
    fireEvent.pointerDown(bubble, down);
    await hold();
    expect(byRole('menu', 'Message actions')).toBeInTheDocument();
    expect(fireEvent.click(bubble)).toBe(false);
    expect(fireEvent.click(bubble)).toBe(true);
  });

  it('works with the keyboard and gives the focus back', async () => {
    await open();
    const [button] = screen.getAllByLabelText('Message actions');
    button.focus();
    await userEvent.keyboard('{Enter}');
    expect(document.activeElement).toHaveAccessibleName('Thumbs up');
    await userEvent.keyboard('{End}');
    expect(document.activeElement).toHaveTextContent('Delete');
    await userEvent.keyboard('{Escape}');
    expect(button).toHaveFocus();
  });
});

describe('replying', () => {
  it('sends which message it answers, and shows the quote', async () => {
    await open();
    await choose('Lunch at one?', 'Reply');
    expect(screen.getByText('Reply to Omar Haddad')).toBeVisible();
    await userEvent.type(field(), 'Make it two{Enter}');
    expect(screen.queryByText('Reply to Omar Haddad')).toBeNull();
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0][2]).toMatchObject({ text: 'Make it two', replyToId: 'm6' });
  });

  it('can be cancelled without losing the text', async () => {
    await open();
    await choose('Lunch at one?', 'Reply');
    await userEvent.type(field(), 'Hm{Escape}');
    expect(field()).toHaveValue('Hm');
    expect(screen.queryByText('Reply to Omar Haddad')).toBeNull();
  });

  it('follows the original, and loads it when it is further up', async () => {
    const replyTo = { id: 'm2', seq: 2, senderId: 'omar', text: 'Old', attachments: [] };
    server.messages[2].replyTo = replyTo;
    server.hasOlder = true;
    const { store } = await open();
    fireEvent.click(screen.getByText('Old'));
    await waitFor(() => expect(store.getState().messages.byConversation.c1.items[0].seq).toBe(1));
    const gone = message(2, { text: '', deletedAt: ago(0), updatedAt: ago(0) });
    act(() => store.dispatch(messageChanged(gone)));
    await waitFor(() => expect(screen.queryByText('Old')).toBeNull());
    expect(store.getState().messages.byConversation.c1.items.at(-1).replyTo.isDeleted).toBe(true);
    expect(screen.getByText('Deleted message')).toBeInTheDocument();
  });
});

describe('editing', () => {
  it('saves the change and brings the draft back', async () => {
    await open();
    await userEvent.type(field(), 'Draft');
    await choose('See you', 'Edit');
    expect(field()).toHaveValue('See you');
    await userEvent.type(field(), ' there{Enter}');
    await waitFor(() => expect(field()).toHaveValue('Draft'));
    expect(calls).toEqual([['PATCH', 'messages/m8', { text: 'See you there' }]]);
    expect(screen.getByText('See you there')).toBeInTheDocument();
    expect(screen.getByText('Edited')).toBeInTheDocument();
  });

  it('keeps the text when it is refused', async () => {
    await open();
    server.refuse = true;
    await choose('See you', 'Edit');
    await userEvent.type(field(), '!{Enter}');
    expect(await screen.findByText('Messages can be edited for 15 minutes')).toBeVisible();
    expect(field()).toHaveValue('See you!');
  });
});

describe('deleting', () => {
  it('for everyone leaves a note, for me leaves nothing', async () => {
    await open();
    await choose('See you', 'Delete');
    await userEvent.click(screen.getByRole('button', { name: 'Delete for everyone' }));
    expect(await screen.findByText('You deleted this message')).toBeInTheDocument();
    await choose('Lunch at one?', 'Delete');
    expect(screen.queryByRole('button', { name: 'Delete for everyone' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Delete for me' }));
    await waitFor(() => expect(screen.queryByText('Lunch at one?')).toBeNull());
    expect(calls.map(([, path]) => path)).toEqual([
      'messages/m8?for=everyone',
      'messages/m6?for=me',
    ]);
  });
});

describe('reactions', () => {
  it('are added, listed and removed', async () => {
    await open();
    const menu = openMenu('Lunch at one?');
    await userEvent.click(menu.getByRole('menuitemradio', { name: 'Heart', hidden: true }));
    await userEvent.click(await screen.findByText('❤️'));
    const dialog = within(screen.getByRole('dialog', { name: 'Reactions' }));
    expect(dialog.getByText('You')).toBeVisible();
    await userEvent.click(dialog.getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(screen.queryByText('❤️')).toBeNull());
    await choose('Lunch at one?', 'More reactions');
    await userEvent.click(await screen.findByRole('button', { name: 'Rocket' }));
    await screen.findByText('🚀');
    expect(calls.map(([method, , body]) => [method, body])).toEqual([
      ['PUT', { emoji: '❤️' }],
      ['DELETE', null],
      ['PUT', { emoji: '🚀' }],
    ]);
  });
});

describe('emoji in the text field', () => {
  it('go where the cursor is, one after the other', async () => {
    await open();
    const field = screen.getByRole('textbox', { name: 'Message to Omar Haddad' });
    await userEvent.type(field, 'Hello there');
    field.setSelectionRange(5, 5);
    const button = screen.getByRole('button', { name: 'Emoji' });
    await userEvent.click(button);
    const rocket = await screen.findByRole('button', { name: 'Rocket' });
    await userEvent.click(rocket);
    await userEvent.click(rocket);
    expect(field).toHaveValue('Hello🚀🚀 there');
    expect(calls).toEqual([]);

    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Emoji' })).toBeNull();
    expect(field).toHaveFocus();
    await userEvent.click(button);
    await userEvent.click(field);
    expect(screen.queryByRole('dialog', { name: 'Emoji' })).toBeNull();
  });
});

describe('forwarding', () => {
  it('goes to the chosen chats, and a second try repeats the same ids', async () => {
    await open();
    await choose('Lunch at one?', 'Forward');
    const dialog = within(screen.getByRole('dialog', { name: 'Forward message' }));
    await userEvent.type(dialog.getByLabelText('Find a chat'), 'sam');
    await userEvent.click(dialog.getByRole('checkbox', { name: /Sam Lee/ }));
    server.refuse = true;
    await userEvent.click(dialog.getByRole('button', { name: 'Forward' }));
    await dialog.findByRole('alert');
    server.refuse = false;
    await userEvent.click(await dialog.findByRole('button', { name: 'Forward' }));
    expect(await screen.findByText('Forwarded to Sam Lee')).toBeVisible();
    expect(calls[0][2].targets).toMatchObject([{ conversationId: 'c2' }]);
    expect(calls[1]).toEqual(calls[0]);
  });
});

it('ignores changes to messages that are not loaded', async () => {
  const { store } = await open();
  act(() => {
    store.dispatch(messageChanged(message(2, { text: 'Changed', updatedAt: ago(0) })));
    store.dispatch(messagesActions.messagesReceived({ id: 'c1', messages: [message(3)] }));
  });
  const seqs = store.getState().messages.byConversation.c1.items.map((m) => m.seq);
  expect(seqs).toEqual([6, 7, 8]);
});
