import { io } from 'socket.io-client';
import { receiveChunk, restoreAssistant } from '../features/assistant/assistantActions.js';
import { assistantActions } from '../features/assistant/assistantSlice.js';
import { connectionLost, connectionReady } from '../features/connection/connectionSlice.js';
import {
  growReply,
  messageChanged,
  restoreConnection,
} from '../features/messages/messageActions.js';
import { sharedApi } from '../features/attachments/sharedApi.js';
import { groupsApi } from '../features/groups/groupsApi.js';
import { toastShown } from '../features/toast/toastSlice.js';
import { messagesActions } from '../features/messages/messagesSlice.js';
import {
  conversationRemoved,
  conversationsReceived,
  positionsRaised,
  presenceUpdated,
  selectConversation,
} from '../features/conversations/conversationsSlice.js';
import { typingStarted, typingStopped } from '../features/typing/typingSlice.js';
import { api, refreshSession } from './api.js';

const CONVERSATION_EVENTS = [
  'conversation:new',
  'conversation:updated',
  'request:new',
  'request:accepted',
];

// The sender repeats it every 3 seconds. Should "stop" get lost, it ends by itself.
const TYPING_EXPIRES_MS = 6_000;

let connection = null;

/** For small signals that are worthless later, so they are dropped without a connection. */
export function tellServer(event, payload) {
  if (connection?.connected) connection.emit(event, payload);
}

/** Keeps one live connection open for as long as someone is signed in. */
export function followSocket(store) {
  // Production connects straight to Render, because Vercel only forwards normal requests.
  const socket = io(import.meta.env.VITE_SOCKET_URL || window.location.origin, {
    autoConnect: false,
    transports: ['websocket'],
    auth: (send) => send({ token: store.getState().session.accessToken }),
  });

  connection = socket;

  const isSignedIn = () => store.getState().session.status === 'signedIn';

  /** Renews the token and reconnects. Signs out when the session turns out to be over. */
  async function reconnect() {
    const result = await refreshSession(store);
    if (result === 'renewed') socket.connect();
    else if (result === 'unavailable') setTimeout(() => isSignedIn() && reconnect(), 3_000);
  }

  // What this browser has confirmed since it connected, by conversation.
  const confirmed = new Map();

  /** Tells the server which messages arrived here, so the sender sees "delivered". */
  function confirmDelivered() {
    for (const chat of Object.values(store.getState().conversations.entities)) {
      const known = Math.max(chat.lastDeliveredSeq, confirmed.get(chat.id) ?? 0);
      if (chat.status === 'accepted' && chat.lastSeq > known) {
        confirmed.set(chat.id, chat.lastSeq);
        socket.emit('receipt:delivered', { id: chat.id, seq: chat.lastSeq });
      }
    }
  }

  function restore() {
    store.dispatch(restoreConnection());
    store.dispatch(restoreAssistant());
  }

  socket.on('ready', () => {
    // Confirmations may have been lost with the old connection.
    confirmed.clear();
    store.dispatch(connectionReady());
    // Anything may have happened before this moment, also between loading the page and now.
    store.dispatch(api.util.invalidateTags(['Conversations']));
    restore();
  });
  window.addEventListener('online', () => {
    if (!isSignedIn()) return;
    // A short outage can fail requests without ending the socket, so "ready" would not come.
    if (socket.connected) restore();
    // An attempt that began without a network can hang for 20 seconds. Start a new one now.
    else socket.disconnect().connect();
  });
  socket.on('connect_error', (error) => {
    if (isSignedIn()) store.dispatch(connectionLost());
    // Socket.IO retries network problems by itself, but not a refused token.
    if (error.message === 'UNAUTHENTICATED' && isSignedIn()) reconnect();
  });
  socket.on('disconnect', (reason) => {
    if (isSignedIn()) store.dispatch(connectionLost());
    // The server closes the connection when the session ends.
    if (reason === 'io server disconnect' && isSignedIn()) reconnect();
  });

  CONVERSATION_EVENTS.forEach((event) =>
    socket.on(event, ({ conversation }) => store.dispatch(conversationsReceived([conversation]))),
  );
  socket.on('conversation:read', (payload) => store.dispatch(positionsRaised(payload)));
  socket.on('receipt:updated', (payload) => store.dispatch(positionsRaised(payload)));
  socket.on('presence:updated', (payload) => store.dispatch(presenceUpdated(payload)));

  const typingTimers = new Map();
  function endTyping({ id, userId }) {
    clearTimeout(typingTimers.get(`${id}:${userId}`));
    typingTimers.delete(`${id}:${userId}`);
    store.dispatch(typingStopped({ id, userId }));
  }
  socket.on('typing:start', ({ id, userId, name }) => {
    clearTimeout(typingTimers.get(`${id}:${userId}`));
    typingTimers.set(
      `${id}:${userId}`,
      setTimeout(() => endTyping({ id, userId }), TYPING_EXPIRES_MS),
    );
    store.dispatch(typingStarted({ id, userId, name }));
  });
  socket.on('typing:stop', endTyping);

  socket.on('message:new', ({ message }) => {
    const id = message.conversationId;
    endTyping({ id, userId: message.senderId });
    store.dispatch(messagesActions.messagesReceived({ id, messages: [message] }));
    if (message.attachments?.length > 0) {
      store.dispatch(sharedApi.util.invalidateTags([{ type: 'Shared', id }]));
    }
    if (message.type === 'system') {
      store.dispatch(groupsApi.util.invalidateTags([{ type: 'Members', id }]));
    }
  });
  socket.on('message:updated', ({ message }) => store.dispatch(messageChanged(message)));
  socket.on('conversation:removed', ({ id }) => {
    const known = selectConversation(store.getState(), id);
    if (known?.type === 'group') {
      store.dispatch(toastShown({ message: `You are no longer in ${known.name}` }));
    }
    store.dispatch(conversationRemoved(id));
    // If it is open, asking again finds out that it is gone.
    store.dispatch(api.util.invalidateTags(['Conversations']));
  });

  // Answers of the AI in chats with other people. The finished one comes as a new message.
  socket.on('ai:started', (payload) => store.dispatch(messagesActions.aiStarted(payload)));
  socket.on('ai:chunk', (payload) => store.dispatch(growReply(payload)));
  socket.on('ai:ended', (payload) => store.dispatch(messagesActions.aiEnded(payload)));
  socket.on('ai:failed', ({ error }) =>
    store.dispatch(
      toastShown({ message: `The AI did not answer. ${error.message}`, tone: 'error' }),
    ),
  );
  for (const name of ['started', 'ended', 'cleared']) {
    socket.on(`assistant:${name}`, (payload) => store.dispatch(assistantActions[name](payload)));
  }
  socket.on('assistant:chunk', (payload) => store.dispatch(receiveChunk(payload)));

  let wasSignedIn = false;
  let lastConversations = null;
  function follow() {
    const { conversations } = store.getState();
    if (socket.connected && conversations !== lastConversations) {
      lastConversations = conversations;
      confirmDelivered();
    }
    if (isSignedIn() === wasSignedIn) return;
    wasSignedIn = isSignedIn();
    if (wasSignedIn) socket.connect();
    else socket.disconnect();
  }
  store.subscribe(follow);
  follow();
}
