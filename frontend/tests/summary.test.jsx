import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { sessionStarted } from '../src/features/auth/sessionSlice.js';
import { jsonResponse, mockFetch, renderApp } from './helpers.jsx';

const at = (minute) => new Date(Date.UTC(2026, 0, 1, 10, minute)).toISOString();
const person = (id, name) => ({ id, name, username: id, avatarUrl: null, about: '' });
const me = person('priya', 'Priya Nair');
const message = (seq) => ({
  ...{ id: `m${seq}`, conversationId: 'c1', seq, clientId: `client-${seq}`, type: 'text' },
  ...{ senderId: 'omar', text: `Message ${seq}`, attachments: [], reactions: [] },
  ...{ createdAt: at(seq), updatedAt: at(seq) },
});
const ok = (data) => jsonResponse({ success: true, data });
const fail = (status, code, text) =>
  jsonResponse({ success: false, error: { code, message: text } }, status);

let server;
beforeEach(() => {
  server = {
    ...{ lastSeq: 30, lastReadSeq: 5, isAiOn: true, first: 1, asked: [] },
    summary: () =>
      ok({
        points: [
          {
            text: 'Omar wants the **stove**',
            sources: [
              { seq: 8, senderId: 'omar', createdAt: at(8) },
              { seq: 9, senderId: 'priya', createdAt: at(9) },
            ],
          },
        ],
        ...{ messageCount: 25, isShortened: false },
      }),
  };
  mockFetch(async (request) => {
    const path = new URL(request.url).pathname.replace('/api/', '');
    const { lastSeq, lastReadSeq, isAiOn, first } = server;
    const chat = {
      ...{ id: 'c1', type: 'direct', person: person('omar', 'Omar Haddad'), presence: null },
      ...{ status: 'accepted', isRequester: true, isAiOn, lastSeq, lastReadSeq },
      ...{ lastDeliveredSeq: lastSeq, deliveredSeq: 0, readSeq: 0 },
      ...{ lastMessage: message(lastSeq), lastMessageAt: at(30), updatedAt: at(30) },
    };
    if (path === 'ai') return ok({ isAvailable: false });
    if (path === 'conversations') return ok({ conversations: [chat], nextCursor: null });
    if (path.endsWith('/summary')) {
      server.asked.push(await request.json());
      return server.summary();
    }
    if (path.endsWith('/messages')) {
      const count = lastSeq - first + 1;
      const messages = Array.from({ length: count }, (_, index) => message(first + index));
      // Older pages never arrive, so the start of the list stays where it is.
      if (new URL(request.url).searchParams.has('before')) return new Promise(() => {});
      return ok({ messages, hasOlder: first > 1, aiReplies: [] });
    }
    return ok({ conversation: chat, lastReadSeq });
  });
});
async function open() {
  renderApp('/chats/c1', (store) => store.dispatch(sessionStarted({ user: me, accessToken: 't' })));
  // The chat list shows the last message too, so this waits for one that only the chat has.
  await screen.findByText(`Message ${server.lastSeq - 1}`);
}
const offer = () => screen.queryByText('Summarise unread');

describe('the summary of unread messages', () => {
  it('is offered at the new messages, and lists the messages each point came from', async () => {
    await open();
    expect(screen.getByText('New messages')).toBeInTheDocument();
    expect(screen.queryByText('25 new messages')).toBeNull();
    await userEvent.click(offer());
    expect(server.asked).toEqual([{ after: 5, upTo: 30 }]);
    const dialog = within(await screen.findByRole('dialog', { name: /^AI summary/ }));
    // Plain text, because the AI read things that others wrote.
    expect(await dialog.findByText('Omar wants the **stove**')).toBeVisible();
    expect(dialog.getByText(/^Made from 25 messages\./)).toBeVisible();
    expect(dialog.getByRole('button', { name: /^You, / })).toBeVisible();
    await userEvent.click(dialog.getByRole('button', { name: /^Omar Haddad, / }));
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() =>
      expect(screen.getByText('Message 8').closest('.bg-selected')).not.toBeNull(),
    );
  });

  it('is offered above the list when the new messages begin further back', async () => {
    server.first = 10;
    await open();
    expect(screen.getByText('25 new messages')).toBeVisible();
    // The line would be in the wrong place.
    expect(screen.queryByText('New messages')).toBeNull();
    await userEvent.click(offer());
    expect(server.asked).toEqual([{ after: 5, upTo: 30 }]);
  });

  it('is not offered for a few messages', async () => {
    server.lastReadSeq = 11;
    await open();
    expect(screen.getByText('New messages')).toBeInTheDocument();
    expect(offer()).toBeNull();
  });
  it('is not offered with AI off', async () => {
    server.isAiOn = false;
    await open();
    expect(offer()).toBeNull();
  });

  it('can be asked for again after a failure', async () => {
    const works = server.summary;
    server.summary = () => fail(503, 'AI_BUSY', 'The AI is not answering right now.');
    await open();
    await userEvent.click(offer());
    expect(await screen.findByText('The AI is not answering right now.')).toBeVisible();
    server.summary = works;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText(/^Omar wants/)).toBeVisible();
    expect(screen.queryByText('The AI is not answering right now.')).toBeNull();
  });

  it('does not offer another try when there is nothing to read', async () => {
    server.summary = () => fail(409, 'NOTHING_TO_SUMMARISE', 'There is nothing here.');
    await open();
    await userEvent.click(offer());
    expect(await screen.findByText('There is nothing here.')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });
});
