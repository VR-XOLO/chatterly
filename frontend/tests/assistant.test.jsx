import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sessionStarted } from '../src/features/auth/sessionSlice.js';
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

const me = { id: 'me', name: 'Priya Nair', username: 'priya', avatarUrl: null, about: '' };
const at = (minute) => new Date(Date.UTC(2026, 0, 1, 10, minute)).toISOString();
const turn = (seq, fields) => ({
  id: `t${seq}`,
  seq,
  clientId: `client-${seq}`,
  question: `Question ${seq}`,
  answer: { text: `Answer ${seq}`, status: 'complete' },
  createdAt: at(seq),
  updatedAt: at(seq),
  ...fields,
});
const ok = (data) => jsonResponse({ success: true, data });
const fail = (code, message, status) =>
  jsonResponse({ success: false, error: { code, message } }, status);

let server;
beforeEach(() => {
  server = {
    info: { isAvailable: true, isPaidTier: false, leftToday: 30 },
    page: { turns: [], hasOlder: false, reply: null },
    older: { turns: [], hasOlder: false, reply: null },
    calls: [],
    ask: ({ text, clientId }) =>
      ok({ turn: turn(9, { question: text, clientId, answer: null }), replyId: 'r9' }),
  };
  mockFetch(async (request) => {
    const { pathname, searchParams } = new URL(request.url);
    const path = pathname.replace('/api/', '');
    if (!path.startsWith('assistant')) {
      return ok(path === 'ai' ? server.info : { conversations: [], nextCursor: null });
    }
    if (request.method === 'GET')
      return ok(searchParams.has('before') ? server.older : server.page);
    const body = request.method === 'POST' ? await request.json() : undefined;
    server.calls.push([request.method, path, body]);
    if (path === 'assistant/questions') return server.ask(body);
    if (path === 'assistant/regenerate')
      return ok({ turn: server.page.turns.at(-1), replyId: 'r2' });
    return ok({});
  });
});
function open(path = '/chats/assistant') {
  return renderApp(path, (store) => {
    followSocket(store);
    store.dispatch(sessionStarted({ user: me, accessToken: 't' }));
  });
}
const say = (event, payload) => act(async () => fake.handlers[event]?.(payload));
const hear = (event, payload) => say(`assistant:${event}`, payload);
const field = () => screen.findByRole('textbox', { name: 'Question to the AI' });
const messages = () => within(screen.getByRole('region', { name: 'Messages' }));
const askFor = async (text) => userEvent.type(await field(), `${text}{Enter}`);

describe('the assistant', () => {
  it('is reached from the chat list, and says where the words go', async () => {
    open('/chats');
    await userEvent.click(await screen.findByRole('link', { name: /AI assistant/ }));
    expect(await screen.findByText(/Do not write anything private/)).toBeVisible();
    expect(screen.getByText(/people at Google may read it. Answers can be wrong/)).toBeVisible();
  });

  it('is not offered by a server without AI', async () => {
    server.info = { isAvailable: false, isPaidTier: false, leftToday: 0 };
    open();
    expect(await screen.findByText('AI is not available on this server.')).toBeVisible();
    expect(screen.queryByRole('link', { name: /AI assistant/ })).toBeNull();
  });

  it('shows the answer while it is written, with formatting', async () => {
    open();
    await askFor('Loops?');
    expect(await messages().findByText('Loops?')).toBeVisible();
    expect(await messages().findByText('Answering')).toBeVisible();
    await hear('chunk', { replyId: 'r9', at: 0, text: 'Use **for**:\n\n```js\nfor (;;) ' });
    await hear('chunk', { replyId: 'r9', at: 29, text: '{}\n```' });
    expect(messages().getByText('for').tagName).toBe('STRONG');
    expect(messages().getByText('for (;;) {}')).toBeVisible();

    const answer = { text: 'Use **for**:\n\n```js\nfor (;;) {}\n```', status: 'complete' };
    const clientId = server.calls[0][2].clientId;
    const done = turn(9, { question: 'Loops?', clientId, answer, updatedAt: at(10) });
    await hear('ended', { replyId: 'r9', turn: done, error: null });
    expect(messages().queryByText('Answering')).toBeNull();
    expect(messages().getAllByText('Loops?')).toHaveLength(1);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Copy code' }));
    expect(await navigator.clipboard.readText()).toBe('for (;;) {}');
  });

  it('never runs or loads what an answer contains', async () => {
    const text =
      '<img src=x onerror=alert(1)> ![spy](https://evil.example/a.png) [go](javascript:alert(1)) [site](https://example.com)';
    server.page.turns = [turn(1, { answer: { text, status: 'complete' } })];
    open();
    const site = await screen.findByRole('link', { name: 'site' });
    expect(site).toHaveAttribute('rel', 'noopener noreferrer');
    const region = screen.getByRole('region', { name: 'Messages' });
    expect(region.querySelector('img, script')).toBeNull();
    expect(region.querySelector('[href^="javascript"]')).toBeNull();
  });

  it('stops, and offers to answer again', async () => {
    open();
    await askFor('Long one');
    await userEvent.click(await screen.findByRole('button', { name: 'Stop' }));
    expect(server.calls.at(-1)).toEqual(['POST', 'assistant/stop', { replyId: 'r9' }]);
    const stopped = turn(9, { answer: { text: 'Half', status: 'stopped' }, updatedAt: at(10) });
    server.page.turns = [stopped];
    await hear('ended', { replyId: 'r9', turn: stopped, error: null });
    expect(messages().getByText('You stopped this answer.')).toBeVisible();

    await userEvent.click(screen.getByRole('button', { name: 'Answer again' }));
    expect(server.calls.at(-1)).toEqual(['POST', 'assistant/regenerate', { turnId: 't9' }]);
    expect(messages().queryByText('Half')).toBeNull();
    expect(messages().getByText('Answering')).toBeVisible();
  });

  it('explains a failure, with and without words, and offers another try', async () => {
    server.page.turns = [turn(1), turn(2, { answer: null })];
    open();
    expect(await screen.findByText('This question has no answer yet.')).toBeVisible();
    expect(screen.getAllByRole('button', { name: /again/ })).toHaveLength(1);
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    const error = { code: 'AI_BUSY', message: 'The AI is busy.' };
    const broken = turn(2, { answer: { text: 'Hal', status: 'failed' }, updatedAt: at(5) });
    await hear('ended', { replyId: 'r2', turn: broken, error });
    expect(screen.getByText('The answer broke off. The AI is busy.')).toBeVisible();
    expect(screen.getByText('Hal')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeVisible();
  });

  it('keeps a question that was not sent', async () => {
    const answer = server.ask;
    server.ask = () => fail('AI_ANSWERING', 'Wait for the answer.', 409);
    open();
    await askFor('Hello?');
    expect(await screen.findByText('Not sent. Wait for the answer.')).toBeVisible();
    server.ask = answer;
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await messages().findByText('Answering')).toBeVisible();
    const [first, second] = server.calls;
    expect(second).toEqual(first);
  });

  it('catches up with an answer after a lost connection', async () => {
    const open9 = turn(9, { answer: null });
    server.page = {
      ...server.page,
      turns: [open9],
      reply: { id: 'r9', turnId: 't9', text: 'One' },
    };
    open();
    expect(await screen.findByText('One')).toBeVisible();
    // " two" got lost, so the next piece does not fit.
    server.page.reply = { ...server.page.reply, text: 'One two three' };
    await hear('chunk', { replyId: 'r9', at: 7, text: ' three' });
    expect(await screen.findByText('One two three')).toBeVisible();
    await hear('chunk', { replyId: 'r9', at: 7, text: ' three' });
    expect(screen.getByText('One two three')).toBeVisible();

    // It ended while this browser was offline.
    const answer = { text: 'One two three four', status: 'complete' };
    server.page = { turns: [turn(9, { answer, updatedAt: at(11) })], hasOlder: false, reply: null };
    await say('ready');
    expect(await screen.findByText('One two three four')).toBeVisible();
    expect(screen.queryByText('Answering')).toBeNull();
  });

  it('ignores a request that answers after everything is over', async () => {
    let respond;
    server.ask = (body) =>
      new Promise((resolve) => {
        const asked = turn(9, { question: body.text, clientId: body.clientId, answer: null });
        respond = () => resolve(ok({ turn: asked, replyId: 'r9' }));
      });
    open();
    await askFor('Fast');
    const { clientId } = server.calls[0][2];
    const asked = turn(9, { question: 'Fast', clientId, answer: null });
    await hear('started', { turn: asked, replyId: 'r9' });
    const answer = { text: 'Done', status: 'complete' };
    await hear('ended', {
      replyId: 'r9',
      turn: { ...asked, answer, updatedAt: at(10) },
      error: null,
    });
    await act(async () => respond());
    expect(messages().getByText('Done')).toBeVisible();
    expect(messages().queryByText('Answering')).toBeNull();
  });

  it('shows older turns, how many questions are left, and clears', async () => {
    server.info.leftToday = 1;
    server.page = { turns: [turn(5)], hasOlder: true, reply: null };
    server.older = { turns: [turn(4)], hasOlder: false, reply: null };
    open();
    expect(await screen.findByText(/1 question left today/)).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Show older' }));
    expect(await screen.findByText('Answer 4')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Show older' })).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'Clear chat' }));
    const dialog = screen.getByRole('dialog', { name: 'Clear this chat?' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Clear chat' }));
    await waitFor(() => expect(screen.queryByText('Answer 4')).toBeNull());
    expect(server.calls.at(-1).slice(0, 2)).toEqual(['DELETE', 'assistant']);
  });
});
