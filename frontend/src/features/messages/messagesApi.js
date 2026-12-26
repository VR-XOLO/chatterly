import { api } from '../../lib/api.js';

/** Used by the thunks. Messages live in their own slice, because sockets change them too. */
export const messagesApi = api.injectEndpoints({
  endpoints: (build) => ({
    getMessages: build.query({
      query: ({ id, ...params }) => ({ url: `conversations/${id}/messages`, params }),
    }),
    sendMessage: build.mutation({
      query: ({ id, ...body }) => ({
        url: `conversations/${id}/messages`,
        method: 'POST',
        body,
        // Giving up is safe. Trying again cannot store the message twice.
        timeout: 30_000,
      }),
    }),
    editMessage: build.mutation({
      query: ({ id, text }) => ({ url: `messages/${id}`, method: 'PATCH', body: { text } }),
    }),
    /** who is "me" or "everyone". */
    deleteMessage: build.mutation({
      query: ({ id, who }) => ({ url: `messages/${id}`, method: 'DELETE', params: { for: who } }),
    }),
    /** Without an emoji, my reaction is removed. */
    react: build.mutation({
      query: ({ id, emoji }) => ({
        url: `messages/${id}/reaction`,
        ...(emoji ? { method: 'PUT', body: { emoji } } : { method: 'DELETE' }),
      }),
    }),
    forward: build.mutation({
      query: ({ id, targets }) => ({
        url: `messages/${id}/forward`,
        method: 'POST',
        body: { targets },
        timeout: 30_000,
      }),
    }),
    stopAi: build.mutation({
      query: ({ id, replyId }) => ({
        url: `conversations/${id}/ai/stop`,
        method: 'POST',
        body: { replyId },
      }),
    }),
    markRead: build.mutation({
      query: ({ id, seq }) => ({ url: `conversations/${id}/read`, method: 'POST', body: { seq } }),
    }),
  }),
});

export const { useForwardMutation } = messagesApi;
