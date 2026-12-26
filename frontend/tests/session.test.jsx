import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GIVE_UP_AFTER_MS, restoreSession } from '../src/features/auth/restoreSession.js';
import { sessionEnded, sessionStarted } from '../src/features/auth/sessionSlice.js';
import { whenSignedIn } from '../src/features/auth/whenSignedIn.js';
import { api, refreshSession } from '../src/lib/api.js';
import { createStore } from '../src/app/store.js';
import { jsonResponse, mockFetch, renderApp } from './helpers.jsx';

const user = { id: '1', name: 'Priya Nair', username: 'priya', avatarUrl: null };
const session = (accessToken) => jsonResponse({ success: true, data: { accessToken, user } });
const failure = (status, code, details) =>
  jsonResponse(
    { success: false, error: { code, message: `Message for ${code}`, details } },
    status,
  );
const HINT = 'chatterly.user';

/** Routes requests by path. Each handler gets the request. */
const server = (handlers) =>
  mockFetch(async (request) => {
    const path = new URL(request.url).pathname.replace('/api/', '');
    if (path === 'conversations') {
      return jsonResponse({ success: true, data: { conversations: [], nextCursor: null } });
    }
    if (!handlers[path]) throw new Error(`Unexpected request to ${path}`);
    return handlers[path](request);
  });

const { getThing } = api.injectEndpoints({
  endpoints: (build) => ({ getThing: build.query({ query: (id) => `things?id=${id}` }) }),
}).endpoints;

describe('expired access tokens', () => {
  it('are renewed once for several requests, which then succeed', async () => {
    let refreshes = 0;
    server({
      things: (request) =>
        request.headers.get('Authorization') === 'Bearer new'
          ? jsonResponse({ success: true, data: 'thing' })
          : failure(401, 'UNAUTHENTICATED'),
      'auth/refresh': () => {
        refreshes += 1;
        return session('new');
      },
    });
    const store = createStore();
    store.dispatch(sessionStarted({ user, accessToken: 'old' }));
    const results = await Promise.all([1, 2, 3].map((id) => store.dispatch(getThing.initiate(id))));
    expect(results.map((r) => r.data)).toEqual(['thing', 'thing', 'thing']);
    expect(refreshes).toBe(1);
  });

  it('sign the person out when the session has ended', async () => {
    server({
      things: () => failure(401, 'UNAUTHENTICATED'),
      'auth/refresh': () => failure(401, 'SESSION_ENDED'),
    });
    const store = createStore();
    store.dispatch(sessionStarted({ user, accessToken: 'old' }));
    expect(localStorage.getItem(HINT)).toBe('1');
    await store.dispatch(getThing.initiate(1));
    expect(store.getState().session.status).toBe('signedOut');
    expect(localStorage.getItem(HINT)).toBeNull();
  });

  it('do not sign anyone out over a server problem', async () => {
    server({ 'auth/refresh': () => new Response('', { status: 502 }) });
    const store = createStore();
    store.dispatch(sessionStarted({ user, accessToken: 'old' }));
    expect(await refreshSession(store)).toBe('unavailable');
    expect(store.getState().session.status).toBe('signedIn');
  });
});

describe('page load', () => {
  it('makes no request for a visitor who never signed in', async () => {
    const fetchMock = server({});
    const { router } = renderApp('/chats', (store) => store.dispatch(restoreSession()));
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('waits for a sleeping server, then gives up without signing out', async () => {
    vi.useFakeTimers();
    localStorage.setItem(HINT, '1');
    server({ 'auth/refresh': () => new Response('', { status: 502 }) });
    renderApp('/chats', (store) => store.dispatch(restoreSession()));
    const pass = (ms) => act(() => vi.advanceTimersByTimeAsync(ms));

    await pass(4_000);
    expect(screen.getByText(/Waking the server/)).toBeInTheDocument();
    await pass(GIVE_UP_AFTER_MS);
    expect(screen.getByText(/You are still signed in/)).toBeInTheDocument();
    expect(localStorage.getItem(HINT)).toBe('1');

    server({ 'auth/refresh': () => session('new') });
    act(() => screen.getByRole('button', { name: 'Try again' }).click());
    await pass(100);
    expect(screen.getByRole('heading', { name: 'Chats' })).toBeInTheDocument();
  });
});

describe('sign in', () => {
  const signedOut = (store) => store.dispatch(sessionEnded());

  it('checks for empty fields before asking the server', async () => {
    server({});
    renderApp('/login', signedOut);
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Enter your email address')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveFocus();
  });

  it('shows a wrong password, then lets the right one in', async () => {
    let isRight = false;
    server({
      'auth/login': () => (isRight ? session('new') : failure(401, 'WRONG_CREDENTIALS')),
    });
    renderApp('/login', signedOut);
    await userEvent.type(screen.getByLabelText('Email'), 'priya@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'secret{Enter}');
    expect(await screen.findByText('Message for WRONG_CREDENTIALS')).toBeInTheDocument();
    isRight = true;
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('heading', { name: 'Chats' })).toBeInTheDocument();
  });
});

describe('register', () => {
  beforeEach(() => {
    server({
      'auth/username-available': (request) =>
        jsonResponse({
          success: true,
          data: { available: !request.url.endsWith('=priya') },
        }),
      'auth/register': () =>
        failure(409, 'ALREADY_TAKEN', [{ field: 'email', message: 'Email already used' }]),
    });
    renderApp('/register', (store) => store.dispatch(sessionEnded()));
  });

  it('checks the username while typing', async () => {
    const field = screen.getByLabelText('Username');
    await userEvent.type(field, 'Priya');
    expect(await screen.findByText('This username is taken')).toBeInTheDocument();
    await userEvent.type(field, '_n');
    expect(await screen.findByText('priya_n is available')).toBeInTheDocument();
  });

  it('puts server errors next to their field', async () => {
    await userEvent.type(screen.getByLabelText('Name'), 'Priya Nair');
    await userEvent.type(screen.getByLabelText('Username'), 'priya_n');
    await userEvent.type(screen.getByLabelText('Email'), 'priya@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'correct horse');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    await waitFor(() =>
      expect(screen.getByLabelText('Email')).toHaveAccessibleDescription('Email already used'),
    );
  });
});

describe('the live connection', () => {
  it('is loaded at the first sign-in, and again if that failed', async () => {
    vi.useFakeTimers();
    const store = createStore();
    const task = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue();
    whenSignedIn(store, task);
    store.dispatch(sessionEnded());
    expect(task).not.toHaveBeenCalled();
    const start = () => store.dispatch(sessionStarted({ user: { id: 'me' }, accessToken: 't' }));
    start();
    start();
    await vi.advanceTimersByTimeAsync(3_000);
    expect(task).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(9_000);
    expect(task).toHaveBeenCalledTimes(2);
  });
});
