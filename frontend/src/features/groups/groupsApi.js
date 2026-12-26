import { api } from '../../lib/api.js';
import { conversationRemoved } from '../conversations/conversationsSlice.js';
import { storeOne } from '../conversations/conversationsApi.js';

/** Changes answer with the group, and arrive over the socket as well. */
const change = (build, query) =>
  build.mutation({
    query: ({ id, ...args }) => {
      const { path = '', ...rest } = query(args);
      return { url: `conversations/${id}${path}`, ...rest };
    },
    invalidatesTags: (_result, error, { id }) => (error ? [] : [{ type: 'Members', id }]),
    onQueryStarted: storeOne,
  });

export const groupsApi = api
  .enhanceEndpoints({ addTagTypes: ['Conversations', 'Members'] })
  .injectEndpoints({
    endpoints: (build) => ({
      getContacts: build.query({
        query: () => 'conversations/contacts',
        keepUnusedDataFor: 0,
      }),
      /** Refreshed whenever a system message says that something in the group changed. */
      getMembers: build.query({
        query: (id) => `conversations/${id}/members`,
        providesTags: (_result, _error, id) => ['Conversations', { type: 'Members', id }],
      }),
      getReceipts: build.query({
        query: (messageId) => `messages/${messageId}/receipts`,
        keepUnusedDataFor: 0,
      }),
      createGroup: build.mutation({
        query: (body) => ({ url: 'conversations/group', method: 'POST', body }),
        onQueryStarted: storeOne,
      }),
      updateGroup: change(build, (body) => ({ method: 'PATCH', body })),
      saveGroupPhoto: change(build, (body) => ({ path: '/avatar', method: 'PUT', body })),
      removeGroupPhoto: change(build, () => ({ path: '/avatar', method: 'DELETE' })),
      addMembers: change(build, (body) => ({ path: '/members', method: 'POST', body })),
      removeMember: change(build, ({ userId }) => ({
        path: `/members/${userId}`,
        method: 'DELETE',
      })),
      setRole: change(build, ({ userId, role }) => ({
        path: `/members/${userId}`,
        method: 'PATCH',
        body: { role },
      })),
      leaveGroup: build.mutation({
        query: (id) => ({ url: `conversations/${id}/leave`, method: 'POST' }),
        async onQueryStarted(id, { dispatch, queryFulfilled }) {
          try {
            await queryFulfilled;
            dispatch(conversationRemoved(id));
          } catch {
            // The screen shows the error.
          }
        },
      }),
    }),
  });

export const {
  useGetContactsQuery,
  useGetMembersQuery,
  useGetReceiptsQuery,
  useCreateGroupMutation,
  useUpdateGroupMutation,
  useSaveGroupPhotoMutation,
  useRemoveGroupPhotoMutation,
  useAddMembersMutation,
  useRemoveMemberMutation,
  useSetRoleMutation,
  useLeaveGroupMutation,
} = groupsApi;
