import { act, fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GIVE_UP_AFTER_MS, SLOW_AFTER_MS } from '../src/features/status/useServerStatus.js';
import { jsonResponse, mockFetch, renderApp } from './helpers.jsx';

const health = (database = 'up') =>
  jsonResponse({ success: true, data: { status: 'ok', database, version: 'abc1234' } });

const valueOf = (name) => screen.getByText(name, { selector: 'dt' }).nextElementSibling;
// Redux Toolkit groups updates into one animation frame, so results show up a frame later.
const FRAME = 50;
const pass = (ms) => act(() => vi.advanceTimersByTimeAsync(ms));

describe('status page', () => {
  beforeEach(() => vi.useFakeTimers());

  it('is where the start page leads for now', async () => {
    mockFetch(async () => health());
    const { router } = renderApp('/');
    await pass(FRAME);
    expect(router.state.location.pathname).toBe('/status');
  });

  it('shows a working API and database', async () => {
    mockFetch(async () => health());
    renderApp('/status');
    await pass(FRAME);
    expect(valueOf('API')).toHaveTextContent('Working');
    expect(valueOf('Database')).toHaveTextContent('Working');
    expect(valueOf('Version')).toHaveTextContent('abc1234');
  });

  it('shows a database problem separately from the API', async () => {
    mockFetch(async () => health('down'));
    renderApp('/status');
    await pass(FRAME);
    expect(valueOf('API')).toHaveTextContent('Working');
    expect(valueOf('Database')).toHaveTextContent('Not connected');
  });

  it('explains the wait while the server wakes, then recovers by itself', async () => {
    let awake = false;
    mockFetch(async () => (awake ? health() : new Response('<html>', { status: 502 })));
    renderApp('/status');

    await pass(FRAME);
    expect(valueOf('API')).toHaveTextContent('Checking');

    await pass(SLOW_AFTER_MS);
    expect(valueOf('API')).toHaveTextContent('Waking up');
    expect(screen.getByText(/can take about a minute/)).toBeInTheDocument();

    awake = true;
    await pass(5_000);
    expect(valueOf('API')).toHaveTextContent('Working');
    expect(screen.queryByText(/can take about a minute/)).not.toBeInTheDocument();
  });

  it('gives up after 90 seconds, stops asking, and offers a retry', async () => {
    const fetchMock = mockFetch(async () => new Response('', { status: 504 }));
    renderApp('/status');
    await pass(GIVE_UP_AFTER_MS + 100);
    expect(valueOf('API')).toHaveTextContent('Not answering');

    const callsSoFar = fetchMock.mock.calls.length;
    await pass(30_000);
    expect(fetchMock).toHaveBeenCalledTimes(callsSoFar);

    fetchMock.mockImplementation(async () => health());
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await pass(FRAME);
    expect(valueOf('API')).toHaveTextContent('Working');
  });
});

describe('unknown addresses', () => {
  it('shows the not found page with a way back', () => {
    renderApp('/nowhere');
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to the start page' })).toHaveAttribute('href', '/');
  });
});
