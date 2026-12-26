import { api } from '../../lib/api.js';

/** Used by the thunks. The chat lives in its own slice, because the socket writes to it too. */
export const assistantApi = api.injectEndpoints({
  endpoints: (build) => ({
    getTurns: build.query({ query: (params) => ({ url: 'assistant', params }) }),
    ask: build.mutation({
      // Giving up is safe. Trying again cannot ask twice.
      query: (body) => ({ url: 'assistant/questions', method: 'POST', body, timeout: 30_000 }),
    }),
    regenerate: build.mutation({
      query: (turnId) => ({ url: 'assistant/regenerate', method: 'POST', body: { turnId } }),
    }),
    stop: build.mutation({
      query: (replyId) => ({ url: 'assistant/stop', method: 'POST', body: { replyId } }),
    }),
    clear: build.mutation({ query: () => ({ url: 'assistant', method: 'DELETE' }) }),
  }),
});
