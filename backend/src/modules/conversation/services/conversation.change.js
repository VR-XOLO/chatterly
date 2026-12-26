import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { Conversation } from '../models/conversation.model.js';
import { activeMembers, addMessage, isHiddenFrom, notFound, sameId } from './conversation.store.js';

export const isAdmin = (member) => member.role === 'admin';

/** Runs changes that write what happened into the chat, and tells everyone in it. */
export function createChanger({ announcer, onChange = () => {} }) {
  /**
   * Runs one change in a transaction. check gets the chat and the member who acts, and throws
   * if this is not allowed. work gets the current members and a function that stores a system
   * message. It may return who joined or was removed.
   */
  return async function change(actorId, id, check, work) {
    const result = await mongoose.connection.transaction(async (session) => {
      const members = await activeMembers(id, session);
      const me = members.find((m) => sameId(m.userId, actorId));
      let conversation = me && (await Conversation.findById(id).session(session));
      if (!conversation || isHiddenFrom(conversation, actorId)) throw notFound();
      check({ conversation, me });
      const messages = [];
      const say = async (system) => {
        const written = await addMessage({
          conversationId: id,
          senderId: actorId,
          clientId: randomUUID(),
          system,
          session,
        });
        conversation = written.conversation;
        messages.push(written.message);
        return written.message.seq;
      };
      const outcome = await work({ conversation, members, me, say, session });
      return { ...outcome, conversation, messages };
    });

    onChange(result);
    if (result.messages.length > 0) {
      const joined = new Set(result.joined?.map(String));
      await announcer.messagesAdded({
        ...result,
        eventFor: (userId) => (joined.has(userId) ? 'conversation:new' : 'conversation:updated'),
      });
    }
    return result;
  };
}
