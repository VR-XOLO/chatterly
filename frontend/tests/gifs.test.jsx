import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sessionStarted } from '../src/features/auth/sessionSlice.js';
import { summarize } from '../src/lib/files.js';
import { jsonResponse, mockFetch, renderApp } from './helpers.jsx';

vi.mock('../src/features/emoji/EmojiPicker.jsx', () => ({ EmojiPicker: () => <p>All emoji</p> }));

const time = '2026-01-01T10:00:00.000Z';
const me = { id: 'me', name: 'Priya Nair', username: 'priya', avatarUrl: null, about: '' };
const omar = { id: 'omar', name: 'Omar Haddad', username: 'omar', avatarUrl: null, about: 'Hi' };
const message = (seq, fields) => ({
  id: `m${seq}`,
  conversationId: 'c1',
  seq,
  senderId: 'omar',
  clientId: `client-${seq}`,
  type: 'text',
  text: 'Did it work?',
  attachments: [],
  createdAt: time,
  updatedAt: time,
  ...fields,
});
const chat = {
  id: 'c1',
  type: 'direct',
  person: omar,
  presence: null,
  status: 'accepted',
  isRequester: true,
  ...{ lastSeq: 2, lastReadSeq: 2, lastDeliveredSeq: 2, deliveredSeq: 0, readSeq: 0 },
  lastMessage: message(2),
  lastMessageAt: time,
  updatedAt: time,
};
const address = (name) => `https://static.klipy.com/${name}`;
const found = (name, type = 'gif') => {
  const size = (at) => ({
    webp: { url: address(`${name}-${at}.webp`), width: 400, height: 200 },
    jpg: { url: address(`${name}-${at}.jpg`), width: 400, height: 200 },
  });
  return { type, slug: name, title: name, file: { hd: size('hd'), sm: size('sm') } };
};
const sentGif = (name) => ({
  kind: 'gif',
  name,
  format: 'webp',
  url: address(`${name}-hd.webp`),
  thumbUrl: address(`${name}-hd.jpg`),
  width: 400,
  height: 200,
});
const ok = (data) => jsonResponse({ success: true, data });

let key;
let sent;
let asked;
let klipy;
beforeEach(() => {
  key = 'k 1';
  sent = [];
  asked = [];
  klipy = ({ search }) => ({
    data: search === 'nothing' ? [] : [found(search ?? 'party'), found('dance'), found('ad', 'ad')],
    has_next: false,
  });
  mockFetch(async (request) => {
    const url = new URL(request.url ?? request);
    if (url.host === 'api.klipy.com') {
      const search = url.searchParams.get('q') ?? undefined;
      const page = Number(url.searchParams.get('page'));
      asked.push({ path: url.pathname, search, page });
      const data = klipy({ search, page });
      return data ? jsonResponse({ result: true, data }) : jsonResponse({}, 429);
    }
    const path = url.pathname.replace('/api/', '');
    if (path === 'gifs/key') return ok({ key });
    if (path.endsWith('/messages') && request.method === 'POST') {
      const body = await request.json();
      sent.push(body);
      const attachments = body.gif ? [{ kind: 'gif', format: 'webp', ...body.gif }] : [];
      const stored = message(2 + sent.length, { senderId: 'me', ...body, attachments });
      return ok({ message: stored, conversation: { ...chat, lastSeq: stored.seq } });
    }
    if (path.endsWith('/messages')) {
      const messages = [message(1, { text: '', attachments: [sentGif('hello')] }), message(2)];
      return ok({ messages, hasOlder: false });
    }
    return ok({ conversation: chat, conversations: [chat], nextCursor: null });
  });
});

async function open() {
  renderApp('/chats/c1', (store) => store.dispatch(sessionStarted({ user: me, accessToken: 't' })));
  await screen.findByRole('button', { name: /GIF: hello/ });
}
const field = () => screen.getByRole('textbox', { name: /^Message to/ });
const gifs = () => screen.getByRole('group', { name: 'GIFs' });
async function openGifs() {
  await userEvent.click(await screen.findByRole('button', { name: 'Emoji and GIFs' }));
  await userEvent.click(screen.getByRole('button', { name: 'GIFs' }));
}

describe('the GIF tab', () => {
  it('shows popular GIFs, and sends one at once without the text being written', async () => {
    await open();
    await userEvent.type(field(), 'Half a sen');
    await openGifs();
    await userEvent.click(await screen.findByRole('button', { name: 'party' }));

    await waitFor(() => expect(sent).toHaveLength(1));
    const { name, url, thumbUrl, width, height } = sentGif('party');
    expect(sent[0]).toMatchObject({ text: '', gif: { name, url, thumbUrl, width, height } });
    expect(sent[0]).not.toHaveProperty('attachments');
    expect(field()).toHaveValue('Half a sen');
    expect(screen.queryByRole('dialog', { name: 'Emoji and GIFs' })).toBeNull();
    expect(await screen.findByRole('button', { name: 'Stop GIF: party' })).toBeInTheDocument();
    expect(asked).toEqual([{ path: '/api/v1/k%201/gifs/trending', search: undefined, page: 1 }]);
  });

  it('searches once the typing stops, leaves adverts out, and says when nothing fits', async () => {
    await open();
    await openGifs();
    await screen.findByRole('button', { name: 'party' });
    const search = screen.getByRole('searchbox', { name: 'Search KLIPY' });
    await userEvent.type(search, 'cat');
    await within(gifs()).findByRole('button', { name: 'cat' });
    expect(within(gifs()).getAllByRole('button')).toHaveLength(2);
    expect(asked.map((one) => one.search)).toEqual([undefined, 'cat']);

    await userEvent.clear(search);
    await userEvent.type(search, 'nothing');
    await screen.findByText(/No GIFs found for/);
  });

  it('loads more, and offers to try again after a failure', async () => {
    let isDown = true;
    klipy = ({ page }) => (isDown ? null : { data: [found(`page ${page}`)], has_next: page === 1 });
    await open();
    await openGifs();
    await screen.findByText('The GIFs could not be loaded.');
    isDown = false;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await userEvent.click(await screen.findByRole('button', { name: 'More GIFs' }));
    await screen.findByRole('button', { name: 'page 2' });
    expect(screen.getByRole('button', { name: 'page 1' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'More GIFs' })).toBeNull();
  });

  it('is not there without a key', async () => {
    key = null;
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Emoji' }));
    await screen.findByText('All emoji');
    expect(screen.queryByRole('button', { name: 'GIFs' })).toBeNull();
  });
});

describe('a GIF in a message', () => {
  const picture = () => screen.getByRole('button', { name: /GIF: hello/ }).querySelector('img');

  it('stops and starts with a click', async () => {
    await open();
    expect(picture()).toHaveAttribute('src', address('hello-hd.webp'));
    fireEvent.click(screen.getByRole('button', { name: 'Stop GIF: hello' }));
    expect(picture()).toHaveAttribute('src', address('hello-hd.jpg'));
    fireEvent.click(screen.getByRole('button', { name: 'Play GIF: hello' }));
    expect(picture()).toHaveAttribute('src', address('hello-hd.webp'));
  });

  it('holds still for people who ask for less motion, also in the list', async () => {
    window.matchMedia = vi.fn((query) => ({
      matches: query.includes('reduced-motion'),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    await open();
    expect(picture()).toHaveAttribute('src', address('hello-hd.jpg'));
    await openGifs();
    expect(await screen.findByRole('img', { name: 'party' })).toHaveAttribute(
      'src',
      address('party-sm.jpg'),
    );
  });

  it('is called a GIF where there is only one line', () => {
    const attachments = [{ kind: 'gif', name: 'party' }];
    expect(summarize({ text: '', attachments })).toBe('GIF');
    expect(summarize({ text: 'Yes', attachments })).toBe('GIF: Yes');
  });
});
