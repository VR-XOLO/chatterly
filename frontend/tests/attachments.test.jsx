import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sessionStarted } from '../src/features/auth/sessionSlice.js';
import { checkFile, formatBytes, summarize } from '../src/lib/files.js';
import { jsonResponse, mockFetch, renderApp } from './helpers.jsx';

const uploads = vi.hoisted(() => []);
vi.mock('../src/lib/upload.js', () => ({
  uploadFile: (signature, file, options) =>
    new Promise((resolve, reject) => uploads.push({ file, resolve, reject, ...options })),
}));

const time = '2026-01-01T10:00:00.000Z';
const me = { id: 'me', name: 'Priya Nair', username: 'priya', avatarUrl: null, about: '' };
const omar = { id: 'omar', name: 'Omar Haddad', username: 'omar', avatarUrl: null, about: 'Hi' };
const photo = (name) => ({
  kind: 'image',
  name,
  format: 'png',
  bytes: 1000,
  width: 800,
  height: 400,
  url: `https://img.example/${name}`,
  viewUrl: `https://img.example/view/${name}`,
  thumbUrl: `https://img.example/thumb/${name}`,
});
const pdf = {
  kind: 'file',
  name: 'Plan.pdf',
  format: 'pdf',
  bytes: 2048,
  url: 'https://f.example/1',
};
const message = (seq, fields) => ({
  id: `m${seq}`,
  conversationId: 'c1',
  seq,
  senderId: 'omar',
  clientId: `client-${seq}`,
  type: 'text',
  text: '',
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
  lastMessage: { ...message(2), attachments: [pdf] },
  lastMessageAt: time,
  updatedAt: time,
};
const ok = (data) => jsonResponse({ success: true, data });

let sent;
beforeEach(() => {
  uploads.length = 0;
  sent = [];
  vi.stubGlobal('createImageBitmap', async (file) => {
    if (file.name.startsWith('broken')) throw new Error('not an image');
    return { width: 800, height: 400, close() {} };
  });
  URL.createObjectURL = vi.fn(() => 'blob:preview');
  URL.revokeObjectURL = vi.fn();
  mockFetch(async (request) => {
    const url = new URL(request.url ?? request);
    const path = url.pathname.replace('/api/', '');
    if (path === 'uploads/signature') {
      const { kind } = await request.json();
      return ok({ url: 'https://upload.example', fields: { public_id: `id-${kind}` } });
    }
    if (path.endsWith('/shared')) {
      const isImage = url.searchParams.get('kind') === 'image';
      const item = { id: 's1', senderId: 'me', createdAt: time };
      return ok({ items: [{ ...(isImage ? photo('a.png') : pdf), ...item }], nextBefore: null });
    }
    if (path.endsWith('/messages') && request.method === 'POST') {
      const body = await request.json();
      sent.push(body);
      const stored = message(3, { senderId: 'me', ...body, attachments: [pdf] });
      return ok({ message: stored, conversation: { ...chat, lastSeq: 3, lastReadSeq: 3 } });
    }
    if (path.endsWith('/messages')) {
      const messages = [
        message(1, { attachments: [photo('a.png'), photo('b.png')] }),
        message(2, { attachments: [pdf] }),
      ];
      return ok({ messages, hasOlder: false });
    }
    return ok({ conversation: chat, conversations: [chat], nextCursor: null });
  });
});

async function open(path = '/chats/c1') {
  const app = renderApp(path, (store) =>
    store.dispatch(sessionStarted({ user: me, accessToken: 't' })),
  );
  await screen.findByLabelText('Choose files');
  return app;
}
const file = (name, content = 'content') => new File([content], name);
const pick = (...files) =>
  fireEvent.change(screen.getByLabelText('Choose files'), { target: { files } });
const tray = () => screen.findByRole('list', { name: 'Attached files' });
const sendButton = () => screen.getByRole('button', { name: 'Send' });
const field = () => screen.getByRole('textbox', { name: /^Message to/ });

describe('attaching', () => {
  it('uploads, shows progress, and sends with a caption once everything arrived', async () => {
    await open();
    pick(file('beach.PNG'), file('Plan.pdf'));
    expect(within(await tray()).getAllByRole('listitem')).toHaveLength(2);
    await waitFor(() => expect(uploads).toHaveLength(2));
    act(() => uploads[0].onProgress(0.5));
    expect(screen.getByRole('progressbar', { name: 'Uploading beach.PNG' })).toHaveValue(0.5);
    await userEvent.type(field(), 'For Saturday');
    expect(sendButton()).toHaveAttribute('aria-disabled', 'true');
    await userEvent.type(field(), '{Enter}');
    expect(sent).toEqual([]);

    await act(async () => uploads.forEach(({ resolve }) => resolve()));
    await userEvent.click(sendButton());
    expect(screen.queryByRole('list', { name: 'Attached files' })).toBeNull();
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({
      text: 'For Saturday',
      attachments: [
        { publicId: 'id-image', name: 'beach.PNG' },
        { publicId: 'id-file', name: 'Plan.pdf' },
      ],
    });
  });

  it('can retry and cancel each file', async () => {
    const { store } = await open();
    pick(file('a.pdf'), file('b.pdf'));
    await waitFor(() => expect(uploads).toHaveLength(2));
    await act(async () => uploads[0].reject(new Error('lost')));
    expect(await screen.findByText('Not uploaded')).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel b.pdf' }));
    expect(uploads[1].signal.aborted).toBe(true);
    await userEvent.click(screen.getByRole('button', { name: 'Retry a.pdf' }));
    await waitFor(() => expect(uploads).toHaveLength(3));
    await act(async () => uploads[2].resolve());
    expect(store.getState().attachments.c1).toMatchObject([{ name: 'a.pdf', status: 'ready' }]);
    await userEvent.click(screen.getByRole('button', { name: 'Remove a.pdf' }));
    expect(store.getState().attachments).toEqual({});
  });

  it('says what cannot be sent, and takes the rest', async () => {
    const { store } = await open();
    pick(file('run.exe'), file('broken.png'), file('ok.pdf'));
    expect(await screen.findByText(/run.exe cannot be sent.*broken.png could not/)).toBeVisible();
    pick(...Array.from({ length: 10 }, (_, i) => file(`${i}.pdf`)));
    expect(await screen.findByText('You can send up to 10 files at once.')).toBeVisible();
    expect(store.getState().attachments.c1).toHaveLength(10);
  });

  it('works by dropping and pasting, but pastes text as text', async () => {
    const { store } = await open();
    const names = () => (store.getState().attachments.c1 ?? []).map(({ name }) => name);
    const dataTransfer = { types: ['Files'], files: [file('dropped.pdf')] };
    fireEvent.dragEnter(document.body, { dataTransfer });
    expect(screen.getByText('Drop to attach')).toBeVisible();
    // Not prevented would mean that the browser leaves the page.
    expect(fireEvent.drop(document.body, { dataTransfer })).toBe(false);
    expect(screen.queryByText('Drop to attach')).toBeNull();
    await waitFor(() => expect(names()).toEqual(['dropped.pdf']));

    const paste = (types) =>
      fireEvent.paste(field(), { clipboardData: { types, files: [file('image.png')] } });
    paste(['text/plain', 'Files']);
    paste(['Files']);
    await waitFor(() => expect(names()).toEqual(['dropped.pdf', 'image.png']));
  });
});

describe('looking at files', () => {
  it('moves through the photos with the arrow keys', async () => {
    await open();
    fireEvent.click(await screen.findByAltText('b.png'));
    const viewer = screen.getByRole('dialog', { name: 'Photo' });
    expect(within(viewer).getByText('2 of 2')).toBeVisible();
    expect(within(viewer).getByText('Omar Haddad')).toBeVisible();
    fireEvent.keyDown(viewer, { key: 'ArrowRight' });
    fireEvent.keyDown(viewer, { key: 'ArrowLeft' });
    expect(within(viewer).getByAltText('a.png')).toHaveAttribute('src', photo('a.png').viewUrl);
    fireEvent.error(within(viewer).getByAltText('a.png'));
    expect(within(viewer).getByText('This photo could not be loaded.')).toBeVisible();
  });

  it('lists what was shared in the info panel', async () => {
    await open('/chats/c1/info');
    const panel = await screen.findByRole('complementary', { name: 'Chat info' });
    // The order of day and month follows the language of the computer.
    const details = /PDF, 2 KB, You, (1 Jan|Jan 1)/;
    expect(await within(panel).findByText(details)).toBeVisible();
    await userEvent.click(within(panel).getByAltText('a.png'));
    expect(screen.getByRole('dialog', { name: 'Photo' })).toBeVisible();
  });
});

describe('files.js', () => {
  it.each([
    ['a.JPEG', 1, { kind: 'image', format: 'jpg' }],
    ['a.b.docx', 1, { kind: 'file', format: 'docx' }],
    ['a.svg', 1, { problem: expect.stringContaining('not supported') }],
    ['pdf', 1, { problem: expect.stringContaining('not supported') }],
    ['a.pdf', 0, { problem: 'a.pdf is empty.' }],
    ['a.pdf', 10 * 1024 * 1024 + 1, { problem: 'a.pdf is larger than 10 MB.' }],
  ])('checks %s with %i bytes', (name, size, expected) => {
    expect(checkFile({ name, size })).toEqual(expected);
  });

  it('writes sizes and summaries', () => {
    expect([900, 2048, 1.5 * 1024 * 1024].map(formatBytes)).toEqual([
      '900 bytes',
      '2 KB',
      '1.5 MB',
    ]);
    const [image, doc] = [
      { kind: 'image', name: 'a.png' },
      { kind: 'file', name: 'b.pdf' },
    ];
    expect(summarize({ text: 'Hi' })).toBe('Hi');
    expect(summarize({ text: '', attachments: [image] })).toBe('Photo');
    expect(summarize({ text: 'Hi', attachments: [image, image, doc] })).toBe(
      '2 photos and b.pdf: Hi',
    );
    expect(summarize({ text: '', attachments: [doc, doc] })).toBe('2 files');
  });
});
