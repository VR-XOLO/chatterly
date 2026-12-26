import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sessionStarted } from '../src/features/auth/sessionSlice.js';
import { mentionsAi } from '../src/features/ai/mention.js';
import { jsonResponse, mockFetch, renderApp } from './helpers.jsx';

const { fake } = vi.hoisted(() => ({ fake: { handlers: {} } }));
vi.mock('socket.io-client', () => ({
  io: () => ({
    connected: true,
    on: (event, handler) => (fake.handlers[event] = handler),
    emit: () => {},
    connect: () => {},
    disconnect: () => {},
  }),
}));
const { followSocket } = await import('../src/lib/socket.js');

const at = (minute) => new Date(Date.UTC(2026, 0, 1, 10, minute)).toISOString();
const person = (id, name) => ({ id, name, username: id, avatarUrl: null, about: '' });
const me = person('priya', 'Priya Nair');
const members = [me, person('omar', 'Omar Haddad'), person('lena', 'Lena Fischer')];
const message = (seq, fields) => ({
  ...{ id: `m${seq}`, conversationId: 'g1', seq, clientId: `client-${seq}`, type: 'text' },
  ...{ senderId: 'omar', text: `Message ${seq}`, attachments: [], reactions: [] },
  ...{ createdAt: at(seq), updatedAt: at(seq) },
  ...fields,
});
const quote = { id: 'm1', seq: 1, senderId: 'omar', text: '@ai When?', attachments: [] };
const answer = (seq, fields) =>
  message(seq, {
    ...{ type: 'ai', senderId: 'ai', askedBy: 'omar', clientId: 'r1', replyTo: quote },
    ...{ text: 'At **nine**', aiStatus: 'complete' },
    ...fields,
  });
const live = (fields) => ({
  ...{ id: 'r1', askedBy: 'omar', replyTo: quote, text: '', isWaiting: false },
  ...fields,
});
const ok = (data) => jsonResponse({ success: true, data });

let server;
beforeEach(() => {
  server = {
    chat: {
      ...{ id: 'g1', type: 'group', person: null, presence: null, name: 'Trip', description: '' },
      ...{ avatarUrl: null, memberCount: 3, role: 'member', status: 'accepted', isAiOn: true },
      ...{ lastSeq: 1, lastReadSeq: 1, lastDeliveredSeq: 1, deliveredSeq: 1, readSeq: 1 },
      ...{ lastMessage: null, lastMessageAt: at(1), updatedAt: at(1) },
    },
    messages: [message(1)],
    aiReplies: [],
    sent: [],
  };
  mockFetch(async (request) => {
    const path = new URL(request.url).pathname.replace('/api/', '');
    if (request.method === 'POST') server.sent.push([path, await request.json()]);
    if (path === 'ai') return ok({ isAvailable: false });
    if (path === 'conversations') return ok({ conversations: [server.chat], nextCursor: null });
    if (path.endsWith('/members')) {
      return ok({ members: members.map((m) => ({ ...m, role: 'member' })), former: [] });
    }
    if (path.endsWith('/messages') && request.method === 'GET') {
      const { messages, aiReplies } = server;
      return ok({ messages, hasOlder: false, isComplete: true, aiReplies });
    }
    return ok({ conversation: server.chat, message: message(2), lastReadSeq: 1 });
  });
});
async function open() {
  const app = renderApp('/chats/g1', (store) => {
    followSocket(store);
    store.dispatch(sessionStarted({ user: me, accessToken: 't' }));
  });
  await screen.findByText('Message 1');
  return app;
}
const field = () => screen.getByRole('textbox', { name: 'Message to Trip' });
const say = (event, payload) => act(async () => fake.handlers[event](payload));
const list = () => within(screen.getByRole('region', { name: 'Messages' }));
const names = () => screen.queryAllByRole('option').map((option) => option.firstChild.textContent);

describe('the mention list', () => {
  it('has the same rule for @ai as the API', () => {
    expect(['@ai hi', 'Hey @AI, hi', '＠ai'].every(mentionsAi)).toBe(true);
    expect(['ai', 'omar@ai.com', '@aisha', '@ai.example'].some(mentionsAi)).toBe(false);
  });

  it('offers the AI and the others, and is used with the keyboard', async () => {
    await open();
    await userEvent.type(field(), 'Hi @');
    await waitFor(() => expect(names()).toEqual(['AI', 'Omar Haddad', 'Lena Fischer']));
    expect(field()).toHaveAttribute('aria-activedescendant', screen.getAllByRole('option')[0].id);
    await userEvent.keyboard('{ArrowUp}');
    expect(screen.getByRole('option', { selected: true })).toHaveTextContent('Lena Fischer');
    // The last name works too.
    await userEvent.keyboard('had');
    expect(names()).toEqual(['Omar Haddad']);
    await userEvent.keyboard('{Enter}');
    expect(field()).toHaveValue('Hi @omar ');
    expect(names()).toEqual([]);
    expect(server.sent).toEqual([]);

    await userEvent.keyboard('@ai');
    // It is written out, so Enter sends.
    expect(names()).toEqual([]);
    expect(screen.getByText(/Recent messages go to Google Gemini/)).toBeVisible();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(server.sent[0][1].text).toBe('Hi @omar @ai'));
  });

  it('closes with Escape, works in the middle of a text, and with a click', async () => {
    await open();
    await userEvent.type(field(), 'and bye');
    await userEvent.type(field(), '@l', { initialSelectionStart: 0, initialSelectionEnd: 0 });
    await waitFor(() => expect(names()).toEqual(['Lena Fischer']));
    await userEvent.click(screen.getByRole('option'));
    expect(field()).toHaveValue('@lena and bye');
    expect(field().selectionStart).toBe(6);

    await userEvent.clear(field());
    await userEvent.type(field(), '@o');
    await waitFor(() => expect(names()).toEqual(['Omar Haddad']));
    await userEvent.keyboard('{Escape}');
    expect(names()).toEqual([]);
    await userEvent.keyboard('m');
    expect(names()).toEqual([]);
  });

  it('does not offer the AI where it is off', async () => {
    server.chat.isAiOn = false;
    await open();
    await userEvent.type(field(), '@');
    await waitFor(() => expect(names()).toEqual(['Omar Haddad', 'Lena Fischer']));
    await userEvent.keyboard('ai ');
    expect(screen.getByText('AI is off in this chat, so it will not answer.')).toBeVisible();
  });
});

// The message list keeps its rows hidden until it has measured them, which jsdom cannot do.
describe('an answer of the AI in a group', () => {
  it('grows for everyone, and says who asked', async () => {
    await open();
    await say('ai:started', { id: 'g1', reply: live() });
    expect(list().getByText('Answering')).toBeInTheDocument();
    expect(list().getByText('AI')).toBeInTheDocument();
    expect(list().getByText('Omar Haddad', { selector: 'button *' })).toBeInTheDocument();
    // Someone else asked, and I am no admin.
    expect(list().queryByText('Stop')).toBeNull();
    await say('ai:chunk', { id: 'g1', replyId: 'r1', at: 0, text: 'At **ni' });
    await say('ai:chunk', { id: 'g1', replyId: 'r1', at: 7, text: 'ne**' });
    expect((await list().findByText('nine')).tagName).toBe('STRONG');

    await say('message:new', { message: answer(2) });
    expect(list().getAllByText('nine')).toHaveLength(1);
    expect(list().queryByText('Answering')).toBeNull();
    // Late news about it changes nothing.
    await say('ai:ended', { id: 'g1', replyId: 'r1' });
    await say('ai:started', { id: 'g1', reply: live() });
    expect(list().queryByText('Answering')).toBeNull();
  });

  it('can be stopped by the person who asked', async () => {
    server.aiReplies = [live({ askedBy: 'priya', text: 'Half', isWaiting: true })];
    await open();
    expect(await list().findByText('Half')).toBeInTheDocument();
    expect(list().getByText('Waiting for the answer before this one')).toBeInTheDocument();
    await userEvent.click(list().getByText('Stop'));
    expect(server.sent).toEqual([['conversations/g1/ai/stop', { replyId: 'r1' }]]);
    await say('ai:ended', { id: 'g1', replyId: 'r1' });
    expect(list().queryByText('Half')).toBeNull();
  });

  it('is complete again after a missed piece', async () => {
    server.aiReplies = [live({ text: 'One' })];
    await open();
    expect(await list().findByText('One')).toBeInTheDocument();
    server.aiReplies = [live({ text: 'One two three' })];
    await say('ai:chunk', { id: 'g1', replyId: 'r1', at: 7, text: ' three' });
    expect(await list().findByText('One two three')).toBeInTheDocument();
  });

  it('tells the person who asked when there is none', async () => {
    await open();
    const error = { code: 'AI_LIMIT_REACHED', message: 'Try again tomorrow.' };
    await say('ai:failed', { id: 'g1', error });
    expect(screen.getByText('The AI did not answer. Try again tomorrow.')).toBeVisible();
  });

  it('shows where a link leads when its text does not say so', async () => {
    const text =
      '[your bank](https://evil.example/x) and [https://bank.example](https://bank.example.evil.example) and https://good.example/a';
    server.messages.push(answer(2, { text, aiStatus: 'cut' }));
    await open();
    expect(await list().findByText('(evil.example)')).toBeInTheDocument();
    expect(list().getByText('(bank.example.evil.example)')).toBeInTheDocument();
    expect(list().queryByText('(good.example)')).toBeNull();
    expect(list().getByText('The answer reached its longest length.')).toBeInTheDocument();
  });

  it('is not offered for forwarding, and is deleted by who asked', async () => {
    server.messages.push(answer(2, { askedBy: 'priya', createdAt: new Date().toISOString() }));
    server.chat.lastMessage = { ...answer(2), names: { ai: 'AI' } };
    await open();
    expect(screen.getByText('AI: At nine')).toBeVisible();
    await list().findByText('nine');
    await userEvent.click(list().getAllByLabelText('Message actions')[1]);
    const items = screen.getAllByRole('menuitem', { hidden: true }).map((item) => item.textContent);
    expect(items).toContain('Reply');
    expect(items).not.toContain('Forward');
    expect(items).not.toContain('Edit');
    await userEvent.click(screen.getByRole('menuitem', { name: 'Delete', hidden: true }));
    expect(screen.getByRole('button', { name: 'Delete for everyone' })).toBeVisible();
  });
});
