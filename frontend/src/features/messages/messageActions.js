import { sharedApi } from '../attachments/sharedApi.js';
import { conversationsReceived, positionsRaised } from '../conversations/conversationsSlice.js';
import { toastShown } from '../toast/toastSlice.js';
import { stopVoice } from '../voice/player.js';
import { messagesApi } from './messagesApi.js';
import {
  messagesActions as actions,
  selectHasUnsent,
  selectMessages,
  toQuote,
} from './messagesSlice.js';

const { getMessages, sendMessage, editMessage, deleteMessage, react, markRead, stopAi } =
  messagesApi.endpoints;

const JUMP_PAGE_SIZE = 200;
const CATCH_UP_RETRY_MS = 3_000;

const fetchMessages = (args) => (dispatch) =>
  dispatch(getMessages.initiate(args, { subscribe: false, forceRefetch: true }));

/** Like fetchMessages, and brings the answers of the AI that are being written. */
const fetchWithReplies = (args, store) => async (dispatch) => {
  const { id } = args;
  dispatch(actions.aiRequested(id));
  const result = await dispatch(fetchMessages(args));
  if (result.data) {
    const { aiReplies = [], ...page } = result.data;
    dispatch(store(page));
    dispatch(actions.aiLoaded({ id, replies: aiReplies }));
  }
  return result;
};

/** Loads the newest page. Replaces whatever is loaded. */
const loadNewest = (id) => async (dispatch) => {
  dispatch(actions.pageRequested(id));
  const { error } = await dispatch(
    fetchWithReplies({ id }, (page) => actions.pageLoaded({ id, ...page })),
  );
  if (error) dispatch(actions.pageFailed({ id, error }));
};

export const openConversation = (id) => async (dispatch, getState) => {
  dispatch(actions.conversationOpened(id));
  const { status } = selectMessages(getState(), id);
  if (status === 'idle' || status === 'failed') await dispatch(loadNewest(id));
};

export const loadOlder = (id, limit) => async (dispatch, getState) => {
  const { items, hasOlder, older } = selectMessages(getState(), id);
  if (!hasOlder || older === 'loading') return;
  dispatch(actions.olderRequested(id));
  const { data } = await dispatch(
    fetchMessages({ id, before: items[0].seq, ...(limit && { limit }) }),
  );
  dispatch(data ? actions.olderLoaded({ id, ...data }) : actions.olderFailed(id));
};

/** The last seq before the first gap. Live messages may arrive before the ones that were missed. */
export function lastWithoutGap(items) {
  const gap = items.findIndex((item, i) => i > 0 && item.seq !== items[i - 1].seq + 1);
  return items.at(gap === -1 ? -1 : gap - 1).seq;
}

const catchUp = (id) => async (dispatch, getState) => {
  const { status, items } = selectMessages(getState(), id);
  if (status === 'failed') await dispatch(loadNewest(id));
  if (status !== 'ready' || items.length === 0) return;

  const changedSince = items.reduce((max, m) => (m.updatedAt > max ? m.updatedAt : max), '');
  const { data } = await dispatch(
    fetchWithReplies({ id, after: lastWithoutGap(items), changedSince }, ({ messages }) =>
      actions.messagesReceived({ id, messages }),
    ),
  );
  if (data?.isComplete) return;
  if (data) await dispatch(loadNewest(id));
  else {
    // Without this, missed messages would stay missing. A lost connection starts it again anyway.
    await new Promise((resolve) => setTimeout(resolve, CATCH_UP_RETRY_MS));
    const { messages, connection } = getState();
    if (messages.activeId === id && connection.isLive) await dispatch(catchUp(id));
  }
};

/** What the API needs to know. A GIF always goes alone. */
function toBody(attachments) {
  const [first] = attachments;
  if (!first) return {};
  if (first.kind === 'gif') {
    const { name, url, thumbUrl, width, height } = first;
    return { gif: { name, url, thumbUrl, width, height } };
  }
  return {
    attachments: attachments.map(({ kind, publicId, name, duration, peaks }) => ({
      ...{ publicId, name },
      ...(kind === 'voice' && { voice: { duration, peaks } }),
    })),
  };
}

/** Sends waiting messages one after the other, so they arrive in the order they were written. */
const flush = (id) => async (dispatch, getState) => {
  for (;;) {
    const outbox = selectMessages(getState(), id)?.outbox ?? [];
    const next = outbox.find((message) => message.status === 'queued');
    if (!next || outbox.some((message) => message.status === 'sending')) return;

    const { clientId, text, attachments, replyTo } = next;
    dispatch(actions.sendStarted({ id, clientId }));
    const { data, error } = await dispatch(
      sendMessage.initiate(
        {
          id,
          clientId,
          text,
          ...(replyTo && { replyToId: replyTo.id }),
          ...toBody(attachments),
        },
        { track: false },
      ),
    );
    if (data) {
      dispatch(actions.messagesReceived({ id, messages: [data.message] }));
      dispatch(conversationsReceived([data.conversation]));
      attachments.forEach(({ thumbUrl }) => {
        stopVoice(thumbUrl);
        URL.revokeObjectURL(thumbUrl);
      });
      if (attachments.length > 0) {
        dispatch(sharedApi.util.invalidateTags([{ type: 'Shared', id }]));
      }
    } else dispatch(actions.sendFailed({ id, clientId, error }));
  }
};

export const send =
  (id, text, { attachments = [], replyTo } = {}) =>
  (dispatch) => {
    const message = {
      clientId: crypto.randomUUID(),
      text,
      attachments,
      replyTo: replyTo && toQuote(replyTo),
      createdAt: new Date().toISOString(),
    };
    dispatch(actions.messageQueued({ id, message }));
    return dispatch(flush(id));
  };

export const retry = (id) => (dispatch) => {
  dispatch(actions.sendRetried(id));
  return dispatch(flush(id));
};

const catchingUp = new Set();

/** A piece of an answer. When one before it is missing, the text so far is loaded. */
export const growReply = (chunk) => async (dispatch, getState) => {
  const { id, replyId, at } = chunk;
  const entry = selectMessages(getState(), id);
  if (entry?.status !== 'ready' || entry.ended.includes(replyId)) return;
  const reply = entry.replies.find((one) => one.id === replyId);
  if (reply && at <= reply.text.length) {
    dispatch(actions.aiGrew(chunk));
    return;
  }
  if (catchingUp.has(id)) return;
  catchingUp.add(id);
  try {
    await dispatch(catchUp(id));
  } finally {
    catchingUp.delete(id);
  }
};

export const stopReply = (id, replyId) => async (dispatch) => {
  const { error } = await dispatch(stopAi.initiate({ id, replyId }, { track: false }));
  if (error) dispatch(toastShown({ message: error.message, tone: 'error' }));
};

/** A message that changed, from the API or the live connection. */
export const messageChanged = (message) => (dispatch) => {
  dispatch(actions.messageUpdated(message));
  if (message.deletedAt || message.isHidden) {
    dispatch(sharedApi.util.invalidateTags([{ type: 'Shared', id: message.conversationId }]));
  }
};

/** Runs a change on one message. Returns whether it worked, and says so when it did not. */
const change = (request) => async (dispatch) => {
  const { data, error } = await dispatch(request);
  if (data) dispatch(messageChanged(data.message));
  else dispatch(toastShown({ message: error.message, tone: 'error' }));
  return Boolean(data);
};
const once = { track: false };
export const saveEdit = (id, text) => change(editMessage.initiate({ id, text }, once));
export const remove = (id, who) => change(deleteMessage.initiate({ id, who }, once));
export const setReaction = (id, emoji) => change(react.initiate({ id, emoji }, once));

/**
 * Loads older messages until this one is there. Returns its place in the list, or -1 when it
 * cannot be shown.
 */
export const reach = (id, seq) => async (dispatch, getState) => {
  for (;;) {
    const { items, hasOlder } = selectMessages(getState(), id);
    if (items[0].seq <= seq) {
      return items.findIndex((item) => item.seq === seq && !item.isHidden);
    }
    if (!hasOlder) return -1;
    await dispatch(loadOlder(id, JUMP_PAGE_SIZE));
    const now = selectMessages(getState(), id);
    const isStuck = now?.items[0]?.seq === items[0].seq && now.older !== 'loading';
    if (isStuck || getState().messages.activeId !== id) return -1;
    // Someone scrolled up at the same moment, so that page is already on its way.
    if (now.older === 'loading') await new Promise((resolve) => setTimeout(resolve, 100));
  }
};

/** Shown at once. Should the request fail, restoreConnection repeats it. */
export const read = (id, seq) => async (dispatch) => {
  dispatch(positionsRaised({ id, lastReadSeq: seq }));
  await dispatch(markRead.initiate({ id, seq }, { track: false }));
};

/** Runs whenever the live connection is up again: fetch what was missed, send what waited. */
export const restoreConnection = () => async (dispatch, getState) => {
  dispatch(actions.othersForgotten());
  const { activeId, byConversation } = getState().messages;
  const waiting = Object.keys(byConversation).filter((id) =>
    byConversation[id].outbox.some((message) => message.error?.code === 'SERVER_UNAVAILABLE'),
  );
  if (activeId) {
    await dispatch(catchUp(activeId));
    const seq = getState().conversations.entities[activeId]?.lastReadSeq;
    if (seq) dispatch(read(activeId, seq));
  }
  await Promise.all(waiting.map((id) => dispatch(retry(id))));
};

/** Asks before a reload throws away messages that were not sent. */
export function guardUnsent(store) {
  window.addEventListener('beforeunload', (event) => {
    const state = store.getState();
    const hasFiles = Object.keys(state.attachments).length > 0;
    if (selectHasUnsent(state) || hasFiles) event.preventDefault();
  });
}
