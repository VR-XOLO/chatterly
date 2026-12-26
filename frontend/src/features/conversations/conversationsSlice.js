import { createEntityAdapter, createSelector, createSlice } from '@reduxjs/toolkit';
import { sessionEnded } from '../auth/sessionSlice.js';

const adapter = createEntityAdapter({
  sortComparer: (a, b) =>
    b.lastMessageAt.localeCompare(a.lastMessageAt) || b.id.localeCompare(a.id),
});

/** Positions only ever grow. They change without the conversation itself changing. */
const POSITIONS = ['lastReadSeq', 'lastDeliveredSeq', 'deliveredSeq', 'readSeq'];
const raise = (known, incoming) => {
  for (const key of POSITIONS) {
    if (incoming[key] > known[key]) known[key] = incoming[key];
  }
};

/** The state that began later is the newer one. */
const newerPresence = (known, incoming) =>
  known && incoming && (known.since ?? '') > (incoming.since ?? '') ? known : incoming;

const conversationsSlice = createSlice({
  name: 'conversations',
  initialState: adapter.getInitialState(),
  reducers: {
    /**
     * A slow response must not overwrite something newer that came over the socket. Positions
     * and presence are compared on their own.
     */
    conversationsReceived: (state, { payload }) => {
      const conversations = payload.map((incoming) => {
        const known = state.entities[incoming.id];
        if (!known) return incoming;
        const isOlder = incoming.lastSeq < known.lastSeq || incoming.updatedAt < known.updatedAt;
        const merged = { ...(isOlder ? known : incoming) };
        raise(merged, isOlder ? incoming : known);
        merged.presence = newerPresence(known.presence, incoming.presence);
        return merged;
      });
      adapter.upsertMany(state, conversations);
    },
    /** For any of the positions, my own or those of the other side. */
    positionsRaised: (state, { payload: { id, ...positions } }) => {
      if (state.entities[id]) raise(state.entities[id], positions);
    },
    presenceUpdated: (state, { payload: { userId, presence } }) => {
      for (const conversation of Object.values(state.entities)) {
        if (conversation.person?.id === userId) {
          conversation.presence = newerPresence(conversation.presence, presence);
        }
      }
    },
    /**
     * Drops chats that ended while this browser was away. seen holds what was shown when the
     * list was requested. Anything that changed since then came over the socket and is newer.
     */
    goneRemoved: (state, { payload: { seen, received, isWholeList } }) => {
      const ids = new Set(received.map((c) => c.id));
      const oldest = received.at(-1)?.lastMessageAt;
      const gone = seen.filter(
        (c) =>
          !ids.has(c.id) &&
          state.entities[c.id]?.updatedAt === c.updatedAt &&
          (isWholeList || c.lastMessageAt > oldest),
      );
      adapter.removeMany(
        state,
        gone.map((c) => c.id),
      );
    },
    conversationRemoved: (state, { payload: id }) => adapter.removeOne(state, id),
  },
  extraReducers: (builder) => builder.addCase(sessionEnded, () => adapter.getInitialState()),
});

export const {
  conversationsReceived,
  conversationRemoved,
  goneRemoved,
  positionsRaised,
  presenceUpdated,
} = conversationsSlice.actions;
export const conversationsReducer = conversationsSlice.reducer;

const { selectAll, selectById } = adapter.getSelectors((state) => state.conversations);
export const selectConversation = selectById;

const isRequestToMe = (c) => c.status === 'pending' && !c.isRequester;
const selectRequests = createSelector(selectAll, (all) => all.filter(isRequestToMe));
const selectChats = createSelector(selectAll, (all) => all.filter((c) => !isRequestToMe(c)));

export const selectList = (state, filter) =>
  filter === 'requests' ? selectRequests(state) : selectChats(state);
export const pathOf = (conversation) =>
  `/${isRequestToMe(conversation) ? 'requests' : 'chats'}/${conversation.id}`;

/** The name and photo to show for a chat: the group's own, or those of the other person. */
export const faceOf = ({ person, name, avatarUrl }) => person ?? { name, avatarUrl };
export const isGroup = (conversation) => conversation.type === 'group';

export const unreadIn = (conversation) => conversation.lastSeq - conversation.lastReadSeq;
const sumUnread = (list) => list.reduce((sum, conversation) => sum + unreadIn(conversation), 0);
export const selectUnreadTotal = createSelector(selectAll, sumUnread);
export const selectUnreadInChats = createSelector(selectChats, sumUnread);
