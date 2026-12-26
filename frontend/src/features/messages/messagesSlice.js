import { createSlice } from '@reduxjs/toolkit';
import { sessionEnded } from '../auth/sessionSlice.js';
import { conversationRemoved } from '../conversations/conversationsSlice.js';

/**
 * status:     "loading", "failed" or "ready"
 * items:      messages stored on the server, by seq
 * outbox:     messages written here that the server has not confirmed. Each is "queued",
 *             "sending" or "failed".
 * replies:    answers of the AI that are being written, { id, askedBy, replyTo, text, isWaiting }.
 *             isOld means it was here before the server was asked for them, so it knows better.
 * ended:      ids of the last replies that ended. Whatever arrives late about them is ignored.
 * generation: grows when the list is replaced instead of extended
 */
const newEntry = () => ({
  status: 'idle',
  error: null,
  items: [],
  hasOlder: false,
  older: 'idle',
  outbox: [],
  replies: [],
  ended: [],
  generation: 0,
});

/** Adds messages in order. Known ones are replaced, unless what is here is newer. */
function merge(entry, incoming) {
  const bySeq = new Map(entry.items.map((message) => [message.seq, message]));
  for (const message of incoming) {
    const known = bySeq.get(message.seq);
    if (!known || known.updatedAt <= message.updatedAt) bySeq.set(message.seq, message);
  }
  entry.items = [...bySeq.values()].sort((a, b) => a.seq - b.seq);

  const confirmed = new Set(incoming.map((message) => message.clientId));
  entry.outbox = entry.outbox.filter((message) => !confirmed.has(message.clientId));
  // A finished answer has the id of its reply as the clientId.
  entry.replies = entry.replies.filter((reply) => !confirmed.has(reply.id));
}

const KEEP_ENDED = 20;
const QUOTE_LENGTH = 200;

/** The short copy of a message that a reply shows. The API stores the same one. */
export const toQuote = ({ id, seq, senderId, text, attachments = [], deletedAt }) => ({
  id,
  seq,
  senderId,
  text: Array.from(text).slice(0, QUOTE_LENGTH).join(''),
  attachments: attachments.map(({ kind, name }) => ({ kind, name })),
  isDeleted: Boolean(deletedAt),
});

const messagesSlice = createSlice({
  name: 'messages',
  initialState: { activeId: null, byConversation: {}, drafts: {}, composing: {} },
  reducers: {
    conversationOpened: (state, { payload: id }) => {
      state.activeId = id;
      state.byConversation[id] ??= newEntry();
    },
    conversationClosed: (state, { payload: id }) => {
      if (state.activeId === id) state.activeId = null;
    },
    pageRequested: (state, { payload: id }) => {
      const entry = state.byConversation[id];
      if (entry && entry.status !== 'ready') entry.status = 'loading';
    },
    pageLoaded: (state, { payload: { id, messages, hasOlder } }) => {
      const entry = state.byConversation[id];
      if (!entry) return;
      // Keep only what arrived live while the page was on its way.
      const first = messages[0]?.seq ?? 0;
      entry.items = entry.items.filter((message) => message.seq >= first);
      merge(entry, messages);
      Object.assign(entry, { status: 'ready', error: null, hasOlder, older: 'idle' });
      entry.generation += 1;
    },
    pageFailed: (state, { payload: { id, error } }) => {
      const entry = state.byConversation[id];
      if (entry && entry.status !== 'ready') Object.assign(entry, { status: 'failed', error });
    },
    olderRequested: (state, { payload: id }) => {
      state.byConversation[id].older = 'loading';
    },
    olderLoaded: (state, { payload: { id, messages, hasOlder } }) => {
      const entry = state.byConversation[id];
      if (!entry) return;
      entry.older = 'idle';
      // The list may have been replaced in the meantime.
      if (messages.length === 0 || messages.at(-1).seq !== entry.items[0]?.seq - 1) return;
      merge(entry, messages);
      entry.hasOlder = hasOlder;
    },
    olderFailed: (state, { payload: id }) => {
      if (state.byConversation[id]) state.byConversation[id].older = 'failed';
    },
    /** For conversations that were never opened, the first page brings everything. */
    messagesReceived: (state, { payload: { id, messages } }) => {
      const entry = state.byConversation[id];
      if (!entry) return;
      // Changes to messages that are not loaded yet would leave a gap in the list.
      const first = entry.items[0]?.seq ?? 0;
      merge(
        entry,
        messages.filter((message) => message.seq >= first),
      );
    },
    /** Someone edited, deleted or reacted. */
    messageUpdated: (state, { payload: message }) => {
      const entry = state.byConversation[message.conversationId];
      if (!entry) return;
      if (entry.items.some((item) => item.seq === message.seq)) merge(entry, [message]);
      // Deleting it only for me does not change what others quoted.
      if (message.isHidden) return;
      for (const { replyTo } of [...entry.items, ...entry.outbox]) {
        if (replyTo?.id === message.id) Object.assign(replyTo, toQuote(message));
      }
    },
    /** Only the open conversation catches up. The others load again when they are opened. */
    othersForgotten: (state) => {
      for (const [id, { outbox }] of Object.entries(state.byConversation)) {
        if (id !== state.activeId) state.byConversation[id] = { ...newEntry(), outbox };
      }
    },

    aiRequested: (state, { payload: id }) => {
      for (const reply of state.byConversation[id]?.replies ?? []) reply.isOld = true;
    },
    aiLoaded: (state, { payload: { id, replies } }) => {
      const entry = state.byConversation[id];
      if (!entry) return;
      const isOver = (reply) =>
        entry.ended.includes(reply.id) || entry.items.some((item) => item.clientId === reply.id);
      const known = new Map(entry.replies.map((reply) => [reply.id, reply]));
      const loaded = replies
        .filter((reply) => !isOver(reply))
        .map((reply) => {
          const text = known.get(reply.id)?.text ?? '';
          return { ...reply, text: text.length > reply.text.length ? text : reply.text };
        });
      const ids = new Set(loaded.map((reply) => reply.id));
      const started = entry.replies.filter((reply) => !reply.isOld && !ids.has(reply.id));
      entry.replies = [...loaded, ...started];
    },
    aiStarted: (state, { payload: { id, reply } }) => {
      const entry = state.byConversation[id];
      if (!entry || entry.ended.includes(reply.id)) return;
      const known = entry.replies.find((one) => one.id === reply.id);
      if (known) known.isWaiting = reply.isWaiting;
      else entry.replies.push(reply);
    },
    /** at is where the piece belongs. The same words can arrive twice after a reconnect. */
    aiGrew: (state, { payload: { id, replyId, at, text } }) => {
      const reply = state.byConversation[id]?.replies.find((one) => one.id === replyId);
      if (!reply || at > reply.text.length || at + text.length <= reply.text.length) return;
      reply.text = reply.text.slice(0, at) + text;
    },
    aiEnded: (state, { payload: { id, replyId } }) => {
      const entry = state.byConversation[id];
      if (!entry) return;
      entry.replies = entry.replies.filter((reply) => reply.id !== replyId);
      entry.ended = [...entry.ended, replyId].slice(-KEEP_ENDED);
    },

    messageQueued: (state, { payload: { id, message } }) => {
      state.byConversation[id].outbox.push({ ...message, status: 'queued' });
    },
    sendStarted: (state, { payload: { id, clientId } }) => {
      const message = state.byConversation[id].outbox.find((m) => m.clientId === clientId);
      message.status = 'sending';
    },
    /** Later messages wait too, so nothing overtakes the one that failed. */
    sendFailed: (state, { payload: { id, clientId, error } }) => {
      const outbox = state.byConversation[id]?.outbox;
      if (!outbox?.some((message) => message.clientId === clientId)) return;
      for (const message of outbox) Object.assign(message, { status: 'failed', error });
    },
    sendRetried: (state, { payload: id }) => {
      for (const message of state.byConversation[id].outbox) {
        if (message.status === 'failed') message.status = 'queued';
      }
    },
    unsentRemoved: (state, { payload: { id, clientId } }) => {
      const entry = state.byConversation[id];
      entry.outbox = entry.outbox.filter((message) => message.clientId !== clientId);
    },

    draftChanged: (state, { payload: { id, text } }) => {
      if (text) state.drafts[id] = text;
      else delete state.drafts[id];
    },
    replyStarted: (state, { payload: { id, message } }) => {
      const { draft } = state.composing[id] ?? {};
      if (draft !== undefined) state.drafts[id] = draft;
      state.composing[id] = { mode: 'reply', message };
    },
    /** The text field shows the message. What was being written comes back afterwards. */
    editStarted: (state, { payload: { id, message } }) => {
      const draft = state.composing[id]?.draft ?? state.drafts[id] ?? '';
      state.composing[id] = { mode: 'edit', message, draft };
      state.drafts[id] = message.text;
    },
    composingEnded: (state, { payload: id }) => {
      const { draft } = state.composing[id] ?? {};
      if (draft) state.drafts[id] = draft;
      else if (draft === '') delete state.drafts[id];
      delete state.composing[id];
    },
  },
  extraReducers: (builder) =>
    builder
      .addCase(sessionEnded, () => messagesSlice.getInitialState())
      .addCase(conversationRemoved, (state, { payload: id }) => {
        delete state.byConversation[id];
        delete state.drafts[id];
        delete state.composing[id];
      }),
});

export const messagesActions = messagesSlice.actions;
export const messagesReducer = messagesSlice.reducer;

export const selectMessages = (state, id) => state.messages.byConversation[id];
export const selectDraft = (state, id) => state.messages.drafts[id] ?? '';
/** What the text field is for besides a new message: { mode: "reply" or "edit", message }. */
export const selectComposing = (state, id) => state.messages.composing[id];
export const selectHasUnsent = (state) =>
  Object.values(state.messages.byConversation).some((entry) => entry.outbox.length > 0);
