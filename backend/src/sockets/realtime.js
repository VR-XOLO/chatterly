import { Server } from 'socket.io';
import { createPresence } from './presence.js';
import { verifyAccessToken } from '../utils/accessToken.js';

const userRoom = (id) => `user:${id}`;
const sessionRoom = (id) => `session:${id}`;
export const conversationRoom = (id) => `conversation:${id}`;

/**
 * Pushes changes to open browsers. Services only call these functions, so they work the same
 * in tests, where no server is attached and every call reaches nobody.
 */
export function createRealtime({ env, logger, offlineAfterMs = 5_000 }) {
  const io = new Server({
    cors: { origin: env.CLIENT_ORIGIN },
    serveClient: false,
    // Browsers only send small signals.
    maxHttpBufferSize: 10_000,
  });
  let hooks = {
    loadConversationIds: async () => [],
    isSessionActive: async () => true,
    onSocket: () => {},
    onPresence: async () => {},
  };
  const presence = createPresence({
    offlineAfterMs,
    onChange: async (userId, state) => {
      try {
        await hooks.onPresence(userId, state);
      } catch (err) {
        logger.error({ err }, 'Could not tell others who is online');
      }
    },
  });

  // An access token works for up to 15 minutes after signing out. A connection would then stay
  // open for good, so the session itself has to exist too.
  io.use(async (socket, next) => {
    const claims = verifyAccessToken(socket.handshake.auth?.token, env.JWT_ACCESS_SECRET);
    try {
      if (claims && (await hooks.isSessionActive(claims.sessionId))) {
        Object.assign(socket.data, claims);
        next();
        return;
      }
    } catch (err) {
      logger.error({ err }, 'Could not check the session of a socket');
    }
    // Browsers then ask for a new token, and keep trying while the server has problems.
    next(new Error('UNAUTHENTICATED'));
  });

  io.on('connection', async (socket) => {
    const { userId, sessionId } = socket.data;
    // Joined first, so a chat created during the lookup below still reaches this socket.
    socket.join([userRoom(userId), sessionRoom(sessionId)]);
    presence.connected(userId);
    socket.on('disconnect', () => presence.disconnected(userId));
    hooks.onSocket(socket);
    try {
      const ids = await hooks.loadConversationIds(userId);
      socket.join(ids.map(conversationRoom));
      // Someone removed from a group during the lookup would otherwise stay in its room.
      const now = new Set(await hooks.loadConversationIds(userId));
      ids.filter((id) => !now.has(id)).forEach((id) => socket.leave(conversationRoom(id)));
      socket.emit('ready');
    } catch (err) {
      logger.error({ err }, 'Could not join the conversations of a socket');
      socket.disconnect(true);
    }
  });

  return {
    attach: (server) => io.attach(server),
    async close() {
      await presence.close();
      await io.close();
    },
    /** The app decides what connecting means. This file only knows about connections. */
    setHooks(given) {
      hooks = given;
    },
    presenceOf: presence.get,

    toUser: (userId, event, payload) => io.to(userRoom(userId)).emit(event, payload),
    toConversation: (conversationId, event, payload) =>
      io.to(conversationRoom(conversationId)).emit(event, payload),
    /** Everyone in the chat except this person, in none of their tabs. */
    toOthers: (userId, conversationId, event, payload) =>
      io.to(conversationRoom(conversationId)).except(userRoom(userId)).emit(event, payload),
    joinConversation: (userId, conversationId) =>
      io.in(userRoom(userId)).socketsJoin(conversationRoom(conversationId)),

    leaveConversation: (userId, conversationId) =>
      io.in(userRoom(userId)).socketsLeave(conversationRoom(conversationId)),

    /** Signed-out browsers lose their connection, notice, and show the sign-in page. */
    disconnectSession: (sessionId) => io.in(sessionRoom(sessionId)).disconnectSockets(true),
    disconnectUser(userId, { exceptSession } = {}) {
      const target = io.in(userRoom(userId));
      (exceptSession ? target.except(sessionRoom(exceptSession)) : target).disconnectSockets(true);
    },
  };
}
