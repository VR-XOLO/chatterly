import { AppError } from '../../utils/AppError.js';
import { deliveredEvent, typingEvent } from './conversation.validation.js';

const TYPING_EVERY_MS = 2_000;
const WINDOW_MS = 10_000;
const EVENTS_PER_WINDOW = 200;

/**
 * What browsers may send over the socket: small signals that come too often for requests.
 * Events that make no sense are ignored, since nobody waits for an answer.
 */
export function listenToSocket(socket, { conversations, logger }) {
  const { userId } = socket.data;
  // For each conversation, when typing was last reported, and whether the others were told.
  const typing = new Map();
  let seen = 0;
  let windowEnd = 0;

  function on(event, schema, handler) {
    socket.on(event, async (payload) => {
      if (Date.now() > windowEnd) {
        windowEnd = Date.now() + WINDOW_MS;
        seen = 0;
      }
      seen += 1;
      const { success, data } = schema.safeParse(payload);
      if (!success || seen > EVENTS_PER_WINDOW) return;
      try {
        await handler(data);
      } catch (err) {
        // For example a chat this person is not in.
        if (!(err instanceof AppError)) logger.error({ err, event }, 'A socket event failed');
      }
    });
  }

  function stopTyping(id) {
    if (typing.get(id)?.isTold) conversations.typingStopped(userId, id);
    typing.delete(id);
  }

  on('receipt:delivered', deliveredEvent, ({ id, seq }) =>
    conversations.markDelivered(userId, id, seq),
  );
  on('typing:start', typingEvent, async ({ id }) => {
    const last = typing.get(id);
    if (last && Date.now() - last.at < TYPING_EVERY_MS) return;
    const current = { at: Date.now(), isTold: last?.isTold ?? false };
    typing.set(id, current);
    const name = await conversations.getTypingName(userId, id).catch((err) => {
      typing.delete(id); // Made-up ids must not pile up.
      throw err;
    });
    // "stop" may have arrived during the check.
    if (!name || typing.get(id) !== current) return;
    current.isTold = true;
    conversations.typingStarted(userId, id, name);
  });
  on('typing:stop', typingEvent, ({ id }) => stopTyping(id));
  socket.on('disconnect', () => [...typing.keys()].forEach(stopTyping));
}
