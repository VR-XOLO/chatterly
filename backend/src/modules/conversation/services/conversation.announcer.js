import { findMessageById, toMessageView } from '../../message/services/message.service.js';
import { Conversation } from '../models/conversation.model.js';
import { isHiddenFrom, activeMembers } from './conversation.store.js';

/** Tells open browsers about changes that are already stored. */
export function createAnnouncer({ realtime, views }) {
  const running = new Map();

  /**
   * One at a time per chat. Otherwise a slow announcement could still reach someone who was
   * removed while it was being prepared.
   */
  function inOrder(id, task) {
    const result = (running.get(id) ?? Promise.resolve()).then(task);
    const settled = result
      .catch(() => {})
      .then(() => {
        if (running.get(id) === settled) running.delete(id);
      });
    running.set(id, settled);
    return result;
  }

  async function sendViews(conversation, eventFor) {
    for (const { userId, view } of await views.forEachMember(conversation)) {
      if (!isHiddenFrom(conversation, userId)) {
        realtime.toUser(userId, eventFor(userId), { conversation: view });
      }
    }
  }

  return {
    /** eventFor(userId) picks the event that carries the new state of the chat. */
    changed: (conversation, eventFor) =>
      inOrder(String(conversation._id), () => sendViews(conversation, eventFor)),

    /**
     * Loads the message at the last moment, so that a later change cannot be overtaken. Not for
     * the whole room: people who joined later, or deleted it for themselves, must not get it.
     */
    messageChanged: (conversationId, messageId) =>
      inOrder(String(conversationId), async () => {
        const message = await findMessageById(messageId);
        const conversation = await Conversation.findById(conversationId).lean();
        for (const { userId, joinedSeq } of await activeMembers(conversationId)) {
          if (message.seq >= joinedSeq && !isHiddenFrom(conversation, userId)) {
            const view = toMessageView(message, userId);
            realtime.toUser(String(userId), 'message:updated', { message: view });
          }
        }
      }),

    /** For the other tabs of one person. */
    messageHidden: (userId, message) => realtime.toUser(userId, 'message:updated', { message }),

    /** New messages, and who joined or was removed with them. */
    messagesAdded({ conversation, messages, joined = [], removed = [], eventFor }) {
      const id = String(conversation._id);
      return inOrder(id, async () => {
        for (const userId of removed) {
          realtime.leaveConversation(userId, id);
          realtime.toUser(userId, 'conversation:removed', { id });
        }
        joined.forEach((userId) => realtime.joinConversation(userId, id));
        for (const message of messages) {
          realtime.toConversation(id, 'message:new', { message: toMessageView(message) });
        }
        await sendViews(conversation, eventFor);
      });
    },
  };
}
