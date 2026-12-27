import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sessionStarted } from '../src/features/auth/sessionSlice.js';
import { toPeaks } from '../src/features/voice/recorder.js';
import { summarize } from '../src/lib/files.js';
import { formatDuration } from '../src/lib/format.js';
import { jsonResponse, mockFetch, renderApp } from './helpers.jsx';

const uploads = vi.hoisted(() => []);
vi.mock('../src/lib/upload.js', () => ({
  uploadFile: (_signature, file) =>
    new Promise((resolve, reject) => uploads.push({ file, resolve, reject })),
}));

// jsdom has no microphone. The E2E test records with the one that Chrome makes up.
const mic = vi.hoisted(() => ({}));
vi.mock('../src/features/voice/recorder.js', async (importOriginal) => ({
  ...(await importOriginal()),
  canRecord: () => mic.canRecord,
  startRecording: (options) => mic.start(options),
}));

const time = '2026-01-01T10:00:00.000Z';
const me = { id: 'me', name: 'Priya Nair', username: 'priya', avatarUrl: null, about: '' };
const omar = { id: 'omar', name: 'Omar Haddad', username: 'omar', avatarUrl: null, about: '' };
const sam = { id: 'sam', name: 'Sam Lee', username: 'sam', avatarUrl: null, about: '' };
const peaks = [10, 100, 50, 20];
const voice = (name, duration) => ({
  ...{ kind: 'voice', name, bytes: 1000, format: 'm4a', duration, peaks },
  url: `https://f.example/${name}`,
});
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
const chat = (id, person) => ({
  id,
  type: 'direct',
  person,
  presence: null,
  status: 'accepted',
  isRequester: true,
  ...{ lastSeq: 2, lastReadSeq: 2, lastDeliveredSeq: 2, deliveredSeq: 0, readSeq: 0 },
  lastMessage: message(2, { attachments: [{ kind: 'voice', name: 'x' }] }),
  lastMessageAt: time,
  updatedAt: time,
});
const ok = (data) => jsonResponse({ success: true, data });

class FakeAudio extends EventTarget {
  static all = [];
  paused = true;
  currentTime = 0;
  playbackRate = 1;
  constructor(src) {
    super();
    this.src = src;
    FakeAudio.all.push(this);
  }
  tell = (event) => act(() => this.dispatchEvent(new Event(event)));
  play() {
    this.paused = false;
    this.dispatchEvent(new Event('play'));
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
    this.dispatchEvent(new Event('pause'));
  }
}

let sent;
let stop;
let tell;
beforeEach(() => {
  uploads.length = 0;
  FakeAudio.all = [];
  sent = [];
  vi.stubGlobal('Audio', FakeAudio);
  URL.createObjectURL = vi.fn(() => 'blob:recording');
  URL.revokeObjectURL = vi.fn();
  stop = vi.fn(async () => ({ blob: new Blob(['sound']), format: 'm4a', duration: 4.2, peaks }));
  mic.canRecord = true;
  mic.start = vi.fn(async (options) => {
    tell = options;
    return { stop };
  });
  mockFetch(async (request) => {
    const url = new URL(request.url ?? request);
    const path = url.pathname.replace('/api/', '');
    if (path === 'uploads/signature') {
      sent.push(await request.json());
      return ok({ url: 'https://upload.example', fields: { public_id: 'id-1' } });
    }
    if (path.endsWith('/messages') && request.method === 'POST') {
      const body = await request.json();
      sent.push(body);
      const attachments = [voice('new', 4.2)];
      const stored = message(3, { senderId: 'me', ...body, attachments });
      return ok({ message: stored, conversation: { ...chat('c1', omar), lastSeq: 3 } });
    }
    if (path.endsWith('/messages')) {
      const messages = [
        message(1, { attachments: [voice('one', 65)] }),
        message(2, { attachments: [voice('two', 8)] }),
      ];
      return ok({ messages, hasOlder: false });
    }
    const conversations = [chat('c1', omar), chat('c2', sam)];
    const conversation = conversations.find((one) => path.endsWith(one.id)) ?? conversations[0];
    return ok({ conversation, conversations, nextCursor: null });
  });
});

async function open() {
  const app = renderApp('/chats/c1', (store) =>
    store.dispatch(sessionStarted({ user: me, accessToken: 't' })),
  );
  await screen.findByRole('button', { name: 'Play voice message, 1:05' });
  return app;
}
const button = (name) => screen.getByRole('button', { name });
const field = () => screen.getByRole('textbox', { name: /^Message to/ });
const record = () => userEvent.click(button('Record a voice message'));
const tray = () => screen.findByRole('list', { name: 'Attached files' });

describe('recording', () => {
  it('shows the time, can be heard before sending, and goes out with its waveform', async () => {
    await open();
    await record();
    act(() => tell.onTick({ seconds: 3.4, levels: [0.1, 0.2] }));
    expect(screen.getByRole('group', { name: 'Recording a voice message' })).toHaveTextContent(
      '0:03',
    );
    expect(button('Stop recording')).toHaveFocus();
    await userEvent.click(button('Stop recording'));

    const preview = within(await tray());
    expect(field()).toHaveFocus();
    await userEvent.click(preview.getByRole('button', { name: 'Play voice message, 0:04' }));
    expect(FakeAudio.all.at(-1)).toMatchObject({ src: 'blob:recording', paused: false });
    expect(button('Send')).toHaveAttribute('aria-disabled', 'true');
    await waitFor(() => expect(uploads).toHaveLength(1));
    await act(async () => uploads[0].resolve());
    await userEvent.click(button('Send'));
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[0]).toEqual({ kind: 'voice', format: 'm4a', bytes: 5 });
    expect(sent[1].attachments).toEqual([
      { publicId: 'id-1', name: 'Voice message.m4a', voice: { duration: 4.2, peaks } },
    ]);
    // Its preview is gone, so nothing could stop it any more.
    expect(FakeAudio.all.at(-1).paused).toBe(true);
    expect(await screen.findAllByRole('button', { name: /^Play voice/ })).toHaveLength(3);
  });

  it('is thrown away with Cancel or Escape', async () => {
    await open();
    await record();
    await userEvent.click(button('Cancel'));
    await record();
    await userEvent.keyboard('{Escape}');
    expect(stop).toHaveBeenCalledTimes(2);
    expect(button('Record a voice message')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Attached files' })).toBeNull();
  });

  it('waits in its chat when it ends by itself or the chat is left', async () => {
    const { router, store } = await open();
    await record();
    await act(async () => tell.onEnd());
    await tray();
    await userEvent.click(button('Cancel Voice message.m4a'));

    await record();
    await act(() => router.navigate('/chats/c2'));
    await waitFor(() => expect(store.getState().attachments.c1).toHaveLength(1));
    expect(store.getState().attachments.c2).toBeUndefined();
  });

  it('is released when the microphone is allowed only after the chat was left', async () => {
    const { router, store } = await open();
    let allow;
    mic.start = () => new Promise((resolve) => (allow = () => resolve({ stop })));
    await record();
    await act(() => router.navigate('/chats/c2'));
    await act(async () => allow());
    expect(stop).toHaveBeenCalledTimes(1);
    expect(store.getState().attachments).toEqual({});
  });

  it.each([
    ['NotAllowedError', /may not use the microphone/],
    ['NotFoundError', /No microphone was found/],
    ['Whatever', /could not be started/],
  ])('says what is wrong after a %s', async (name, sentence) => {
    await open();
    mic.start = () => Promise.reject(new DOMException('', name));
    await record();
    expect(await screen.findByText(sentence)).toBeInTheDocument();
    expect(button('Record a voice message')).toBeInTheDocument();
  });

  it('refuses a recording without any content', async () => {
    stop.mockResolvedValue({ blob: new Blob(), format: 'm4a', duration: 0.2, peaks });
    await open();
    await record();
    await userEvent.click(button('Stop recording'));
    expect(await screen.findByText('The recording was too short')).toBeInTheDocument();
  });

  it('is offered only in an empty field, not on a double click, and not by old browsers', async () => {
    await open();
    expect(screen.queryByRole('button', { name: 'Send' })).toBeNull();
    fireEvent.click(button('Record a voice message'), { detail: 2 });
    expect(mic.start).not.toHaveBeenCalled();
    mic.canRecord = false;
    await userEvent.type(field(), 'Hi');
    expect(screen.queryByRole('button', { name: 'Record a voice message' })).toBeNull();
    await userEvent.clear(field());
    expect(screen.queryByRole('button', { name: 'Record a voice message' })).toBeNull();
    expect(button('Send')).toBeInTheDocument();
  });
});

describe('playing', () => {
  it('stops the one before, and starts over after the end', async () => {
    await open();
    await userEvent.click(button('Play voice message, 1:05'));
    await userEvent.click(button('Play voice message, 0:08'));
    const [one, two] = FakeAudio.all;
    expect([one.paused, two.paused]).toEqual([true, false]);
    expect(button('Pause voice message, 0:08')).toBeInTheDocument();
    two.currentTime = 5;
    two.tell('timeupdate');
    const position = () => screen.getAllByRole('slider', { name: 'Position' })[1];
    expect(position()).toHaveAttribute('aria-valuetext', '0:05 of 0:08');
    two.tell('ended');
    expect(position()).toHaveAttribute('aria-valuetext', '0:00 of 0:08');
    expect(button('Play voice message, 0:08')).toBeInTheDocument();
  });

  it('jumps, and remembers the speed', async () => {
    await open();
    fireEvent.change(screen.getAllByRole('slider', { name: 'Position' })[0], {
      target: { value: 30 },
    });
    const [one] = FakeAudio.all;
    expect(one).toMatchObject({ currentTime: 30, paused: true });
    await userEvent.click(button('Play voice message, 1:05'));
    expect(one.paused).toBe(false);
    await userEvent.click(screen.getAllByRole('button', { name: 'Speed: 1. Change it' })[0]);
    expect(one.playbackRate).toBe(1.5);
    await userEvent.click(button('Play voice message, 0:08'));
    expect(FakeAudio.all[1].playbackRate).toBe(1.5);
  });

  it('says when it cannot be played, and stops in another chat', async () => {
    const { router } = await open();
    await userEvent.click(button('Play voice message, 1:05'));
    FakeAudio.all[0].tell('error');
    expect(screen.getByText('This voice message could not be played.')).toBeInTheDocument();
    await userEvent.click(button('Play voice message, 0:08'));
    await act(() => router.navigate('/chats/c2'));
    expect(FakeAudio.all[1].paused).toBe(true);
  });
});

it('sums up loudness in a fixed number of bars', () => {
  expect(toPeaks([], 2)).toEqual([0, 0]);
  expect(toPeaks([0.1, 0.4, 0.2, 0.1], 2)).toEqual([100, 50]);
  expect(toPeaks([0.5], 3)).toEqual([100, 100, 100]);
  // Silence stays flat.
  expect(toPeaks([0.0002, 0.0001], 2)).toEqual([1, 1]);
});

it('names voice messages and their length', () => {
  const one = { kind: 'voice', name: 'x' };
  expect(summarize({ text: '', attachments: [one] })).toBe('Voice message');
  expect(summarize({ text: '', attachments: [one, one] })).toBe('2 voice messages');
  expect([0, 9.9, 65, 300].map(formatDuration)).toEqual(['0:00', '0:09', '1:05', '5:00']);
});
