import { api } from '../../lib/api.js';
import {
  conversationRemoved,
  conversationsReceived,
  goneRemoved,
  selectList,
} from './conversationsSlice.js';

/** Conversations live in their own slice, because sockets change them too. */
const store = (pick) =>
  async function storeResult(_args, { dispatch, queryFulfilled }) {
    try {
      dispatch(conversationsReceived(pick((await queryFulfilled).data)));
    } catch {
      // The screen shows the error.
    }
  };
export const storeOne = store(({ conversation }) => (conversation ? [conversation] : []));

export const conversationsApi = api
  .enhanceEndpoints({ addTagTypes: ['Conversations'] })
  .injectEndpoints({
    endpoints: (build) => ({
      getConversations: build.query({
        query: ({ filter, cursor }) => ({ url: 'conversations', params: { filter, cursor } }),
        providesTags: ['Conversations'],
        async onQueryStarted({ filter, cursor }, { dispatch, getState, queryFulfilled }) {
          const seen = selectList(getState(), filter);
          try {
            const { conversations, nextCursor } = (await queryFulfilled).data;
            dispatch(conversationsReceived(conversations));
            if (!cursor) {
              const isWholeList = nextCursor === null;
              dispatch(goneRemoved({ seen, received: conversations, isWholeList }));
            }
          } catch {
            // The screen shows the error.
          }
        },
      }),
      getConversation: build.query({
        query: (id) => `conversations/${id}`,
        providesTags: ['Conversations'],
        onQueryStarted: storeOne,
      }),
      findDirect: build.query({
        query: (userId) => `conversations/direct/${userId}`,
        keepUnusedDataFor: 0,
        onQueryStarted: storeOne,
      }),
      startDirect: build.mutation({
        query: (body) => ({ url: 'conversations/direct', method: 'POST', body }),
        onQueryStarted: storeOne,
      }),
      acceptRequest: build.mutation({
        query: (id) => ({ url: `conversations/${id}/accept`, method: 'POST' }),
        onQueryStarted: storeOne,
      }),
      declineRequest: build.mutation({
        query: (id) => ({ url: `conversations/${id}/decline`, method: 'POST' }),
        async onQueryStarted(id, { dispatch, queryFulfilled }) {
          try {
            await queryFulfilled;
            dispatch(conversationRemoved(id));
          } catch {
            // The screen shows the error.
          }
        },
      }),
      searchPeople: build.query({
        query: (q) => ({ url: 'users/search', params: { q } }),
        keepUnusedDataFor: 10,
      }),
    }),
  });

export const {
  useGetConversationsQuery,
  useLazyGetConversationsQuery,
  useGetConversationQuery,
  useLazyFindDirectQuery,
  useStartDirectMutation,
  useAcceptRequestMutation,
  useDeclineRequestMutation,
  useSearchPeopleQuery,
} = conversationsApi;
