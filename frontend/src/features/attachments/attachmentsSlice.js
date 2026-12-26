import { createSlice } from '@reduxjs/toolkit';
import { sessionEnded } from '../auth/sessionSlice.js';
import { conversationRemoved } from '../conversations/conversationsSlice.js';

/**
 * Files added to a message that is still being written, as { [conversationId]: [item] }.
 * status is "uploading", "ready" or "failed". The files themselves are in attachmentActions.js,
 * because the store only holds plain data.
 */
const attachmentsSlice = createSlice({
  name: 'attachments',
  initialState: {},
  reducers: {
    added: (state, { payload: { id, items } }) => {
      state[id] = [...(state[id] ?? []), ...items];
    },
    changed: (state, { payload: { id, key, ...changes } }) => {
      const item = state[id]?.find((other) => other.key === key);
      if (item) Object.assign(item, changes);
    },
    removed: (state, { payload: { id, key } }) => {
      state[id] = state[id]?.filter((item) => item.key !== key);
      if (!state[id]?.length) delete state[id];
    },
    cleared: (state, { payload: id }) => {
      delete state[id];
    },
  },
  extraReducers: (builder) =>
    builder
      .addCase(sessionEnded, () => ({}))
      .addCase(conversationRemoved, (state, { payload: id }) => {
        delete state[id];
      }),
});

export const attachmentsActions = attachmentsSlice.actions;
export const attachmentsReducer = attachmentsSlice.reducer;

const NONE = [];
export const selectAttachments = (state, id) => state.attachments[id] ?? NONE;
