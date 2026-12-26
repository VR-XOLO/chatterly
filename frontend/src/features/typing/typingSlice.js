import { createSlice } from '@reduxjs/toolkit';
import { sessionEnded } from '../auth/sessionSlice.js';
import { connectionLost } from '../connection/connectionSlice.js';

/** Who is typing, as { [conversationId]: { [userId]: name } }. */
const typingSlice = createSlice({
  name: 'typing',
  initialState: {},
  reducers: {
    typingStarted: (state, { payload: { id, userId, name } }) => {
      state[id] ??= {};
      state[id][userId] = name;
    },
    typingStopped: (state, { payload: { id, userId } }) => {
      if (!state[id]) return;
      delete state[id][userId];
      if (Object.keys(state[id]).length === 0) delete state[id];
    },
  },
  extraReducers: (builder) =>
    builder.addCase(sessionEnded, () => ({})).addCase(connectionLost, () => ({})),
});

export const { typingStarted, typingStopped } = typingSlice.actions;
export const typingReducer = typingSlice.reducer;

/** "Omar is typing", or null. */
export function selectTypingText(state, conversationId) {
  const names = Object.values(state.typing[conversationId] ?? {});
  if (names.length === 0) return null;
  if (names.length === 1) return `${names[0]} is typing`;
  if (names.length === 2) return `${names[0]} and ${names[1]} are typing`;
  return `${names.length} people are typing`;
}
