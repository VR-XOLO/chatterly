import { describe, expect, it } from 'vitest';
import { baseQuery } from '../src/lib/api.js';
import { jsonResponse, mockFetch } from './helpers.jsx';

const run = () =>
  baseQuery('anything', { signal: new AbortController().signal, getState: () => ({}) }, {});

describe('baseQuery', () => {
  it('returns only the data of a successful response', async () => {
    mockFetch(async () => jsonResponse({ success: true, data: { id: 1 } }));
    expect((await run()).data).toEqual({ id: 1 });
  });

  it('passes API errors on with their code and details', async () => {
    const error = { code: 'TAKEN', message: 'That username is taken', details: [] };
    mockFetch(async () => jsonResponse({ success: false, error }, 409));
    expect((await run()).error).toEqual({ status: 409, ...error });
  });

  it.each([
    ['a network failure', async () => Promise.reject(new TypeError('Failed to fetch'))],
    ['a proxy error page', async () => new Response('<html>', { status: 502 })],
    ['an empty error', async () => new Response('', { status: 500 })],
    ['a web page instead of the API', async () => new Response('<!doctype html>')],
  ])('reports %s as the server being unavailable', async (_name, implementation) => {
    mockFetch(implementation);
    expect((await run()).error.code).toBe('SERVER_UNAVAILABLE');
  });
});
