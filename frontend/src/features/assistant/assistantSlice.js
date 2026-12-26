import { createSlice } from '@reduxjs/toolkit';
import { sessionEnded } from '../auth/sessionSlice.js';

/**
 * turns:   questions with their answers, by seq
 * reply:   the answer being written, { id, turnId, text }. isOld means it was here before the
 *          newest page was asked for, so the page knows better.
 * endedId: the last reply that ended. Whatever arrives late about it is ignored.
 * pending: my question until the server has it, { clientId, text, error }
 * problem: why the last answer failed, { turnId, message }
 */
const initialState = {
  status: 'idle',
  error: null,
  isRefreshing: false,
  turns: [],
  hasOlder: false,
  older: 'idle',
  reply: null,
  endedId: null,
  pending: null,
  problem: null,
  draft: '',
};

/** Adds turns in order. Known ones are replaced, unless what is here is newer. */
function merge(state, incoming) {
  const byId = new Map(state.turns.map((turn) => [turn.id, turn]));
  for (const turn of incoming) {
    const known = byId.get(turn.id);
    if (!known || known.updatedAt <= turn.updatedAt) byId.set(turn.id, turn);
    if (state.pending?.clientId === turn.clientId) state.pending = null;
  }
  state.turns = [...byId.values()].sort((a, b) => a.seq - b.seq);
}

const assistantSlice = createSlice({
  name: 'assistant',
  initialState,
  reducers: {
    loadStarted: (state) => {
      if (state.status !== 'ready') state.status = 'loading';
      state.isRefreshing = true;
      if (state.reply) state.reply.isOld = true;
    },
    /** The newest page. What was loaded before it stays, if the two belong together. */
    loaded: (state, { payload: { turns, hasOlder, reply } }) => {
      const first = turns[0]?.seq ?? 0;
      const isConnected = hasOlder && state.turns.some((turn) => turn.seq >= first);
      const isInPage = new Set(turns.map((turn) => turn.id));
      state.turns = state.turns.filter(
        (turn) =>
          isInPage.has(turn.id) ||
          (isConnected && turn.seq < first) ||
          // Asked while the page was on its way.
          (state.reply && !state.reply.isOld && turn.id === state.reply.turnId),
      );
      if (!isConnected || state.turns[0]?.seq >= first) state.hasOlder = hasOlder;
      merge(state, turns);

      const isKnown = reply && state.reply?.id === reply.id;
      if (reply && reply.id !== state.endedId) {
        const isBehind = isKnown && reply.text.length < state.reply.text.length;
        state.reply = { ...reply, text: isBehind ? state.reply.text : reply.text };
      } else if (state.reply?.isOld) state.reply = null;
      Object.assign(state, { status: 'ready', error: null, isRefreshing: false, older: 'idle' });
    },
    loadFailed: (state, { payload: error }) => {
      state.isRefreshing = false;
      if (state.status !== 'ready') Object.assign(state, { status: 'failed', error });
    },
    olderRequested: (state) => {
      state.older = 'loading';
    },
    olderLoaded: (state, { payload: { turns, hasOlder } }) => {
      // The chat may have been cleared or loaded again in the meantime.
      if (state.older !== 'loading') return;
      state.older = 'idle';
      state.hasOlder = hasOlder;
      merge(state, turns);
    },
    olderFailed: (state) => {
      state.older = 'failed';
    },

    asked: (state, { payload: { clientId, text } }) => {
      state.pending = { clientId, text, error: null };
    },
    askFailed: (state, { payload: { clientId, error } }) => {
      if (state.pending?.clientId === clientId) state.pending.error = error;
    },
    askRetried: (state) => {
      state.pending.error = null;
    },
    pendingRemoved: (state) => {
      state.pending = null;
    },
    /** From the request and from the socket, in either order. */
    started: (state, { payload: { turn, replyId } }) => {
      if (state.status === 'idle') return;
      merge(state, [turn]);
      if (!replyId || replyId === state.endedId || replyId === state.reply?.id) return;
      state.reply = { id: replyId, turnId: turn.id, text: '' };
      state.problem = null;
    },
    /** at is where the piece belongs. The same words can arrive twice after a reconnect. */
    chunkReceived: ({ reply }, { payload: { replyId, at, text } }) => {
      if (reply?.id !== replyId || at > reply.text.length) return;
      if (at + text.length > reply.text.length) reply.text = reply.text.slice(0, at) + text;
    },
    ended: (state, { payload: { replyId, turn, error } }) => {
      if (state.status === 'idle') return;
      merge(state, [turn]);
      state.endedId = replyId;
      if (state.reply?.id === replyId) state.reply = null;
      if (error) state.problem = { turnId: turn.id, message: error.message };
    },
    cleared: (state) => {
      if (state.status === 'idle') return;
      Object.assign(state, { turns: [], hasOlder: false, older: 'idle', reply: null });
      state.problem = null;
    },
    draftChanged: (state, { payload: text }) => {
      state.draft = text;
    },
  },
  extraReducers: (builder) => builder.addCase(sessionEnded, () => initialState),
});

export const assistantActions = assistantSlice.actions;
export const assistantReducer = assistantSlice.reducer;
export const selectAssistant = (state) => state.assistant;
