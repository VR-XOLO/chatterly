import { api } from '../../lib/api.js';

export const sharedApi = api
  .enhanceEndpoints({ addTagTypes: ['Conversations', 'Shared'] })
  .injectEndpoints({
    endpoints: (build) => ({
      /** The photos or files of a chat, newest first. Refreshed when a message brings more. */
      getShared: build.infiniteQuery({
        infiniteQueryOptions: {
          initialPageParam: null,
          getNextPageParam: (lastPage) => lastPage.nextBefore ?? undefined,
        },
        query: ({ queryArg: { id, kind }, pageParam }) => ({
          url: `conversations/${id}/shared`,
          params: { kind, ...(pageParam && { before: pageParam }) },
        }),
        providesTags: (_result, _error, { id }) => ['Conversations', { type: 'Shared', id }],
      }),
    }),
  });

export const { useGetSharedInfiniteQuery } = sharedApi;
