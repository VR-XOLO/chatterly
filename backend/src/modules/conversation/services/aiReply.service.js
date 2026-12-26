import mongoose from 'mongoose';
import { AppError } from '../../../utils/AppError.js';
import { mentionsAi } from '../../ai/mention.js';
import { createReply, NOT_SAVED, writeAnswer } from '../../ai/services/answer.js';
import { findMessageById, toQuote, toQuoteView } from '../../message/services/message.service.js';
import { Conversation } from '../models/conversation.model.js';
import { Member } from '../models/member.model.js';
import { buildPrompt, withoutLabel } from './aiReply.prompt.js';
import { isAdmin } from './conversation.change.js';
import { addMessage, findForMember, sameId } from './conversation.store.js';

/** One is being written, the others wait. */
const MAX_REPLIES = 4;

const toView = ({ id, question, askedBy, text, isWaiting }) => ({
  ...{ id, askedBy, text, isWaiting },
  replyTo: toQuoteView(question),
});

/**
 * Answers messages with @ai in them, for everyone in the chat to see. One answer at a time per
 * chat. They are kept in memory, because we run one server.
 */
export function createAiReplyService({ ai, aiAccess, announcer, realtime, logger }) {
  // By chat: the answer being written first, then the ones that wait.
  const queues = new Map();
  const running = new Set();
  let isClosed = false;

  const tellAll = (id, event, payload) =>
    realtime.toConversation(id, `ai:${event}`, { id, ...payload });
  const tellAsker = (id, userId, error) => realtime.toUser(userId, 'ai:failed', { id, error });

  /** Stores the answer, unless it may no longer be shown to everyone in the chat. */
  async function store(id, reply, status) {
    const written = await mongoose.connection.transaction(async (session) => {
      const conversation = await Conversation.findById(id).session(session);
      const isSeenByNewcomer = await Member.exists({
        conversationId: id,
        leftAt: null,
        joinedSeq: { $gt: reply.question.seq },
      }).session(session);
      if (!conversation.ai?.isOn || isSeenByNewcomer) return null;
      return addMessage({
        conversationId: id,
        senderId: reply.askedBy,
        // Browsers know the answer by this while it is written, so it just stays where it is.
        clientId: reply.id,
        text: reply.text,
        replyTo: toQuote(await findMessageById(reply.question.messageId, session)),
        aiStatus: status,
        session,
      });
    });
    if (!written) return;
    await announcer.messagesAdded({
      conversation: written.conversation,
      messages: [written.message],
      eventFor: () => 'conversation:updated',
    });
  }

  /** Returns what to tell the person who asked, or null. */
  async function answer(id, reply) {
    const buildRequest = async () => {
      const messages = await aiAccess.read(reply.askedBy, id, {
        upTo: reply.question.seq,
        isForEveryone: true,
      });
      if (messages.at(-1)?.seq !== reply.question.seq) {
        throw new AppError(404, 'QUESTION_GONE', 'The question is no longer there.');
      }
      return {
        ...buildPrompt(messages, await aiAccess.listNames(id)),
        userId: reply.askedBy,
        purpose: 'mention',
      };
    };
    const { status, error } = await writeAnswer({
      ...{ logger, reply, buildRequest },
      ai: { stream: (request) => withoutLabel(ai.stream(request)) },
      onChunk: (chunk) => tellAll(id, 'chunk', chunk),
    });
    if (reply.isCancelled) return reply.reason;
    if (reply.text.trim() === '') return error;
    try {
      await store(id, reply, status);
      return null;
    } catch (err) {
      logger.error({ err }, 'Could not store an answer');
      return NOT_SAVED;
    }
  }

  async function run(id, queue) {
    while (queue.length > 0) {
      const [reply] = queue;
      if (reply.isWaiting) {
        reply.isWaiting = false;
        tellAll(id, 'started', { reply: toView(reply) });
      }
      const error = await answer(id, reply);
      queue.shift();
      tellAll(id, 'ended', { replyId: reply.id });
      if (error) tellAsker(id, reply.askedBy, error);
    }
    queues.delete(id);
  }

  return {
    /** Looks at a message that was just stored. The person who sent it does not wait for this. */
    consider({ conversation, message }) {
      if (isClosed || !ai.isAvailable || !conversation.ai?.isOn) return;
      if (!mentionsAi(message.text)) return;
      const id = String(conversation._id);
      const askedBy = String(message.senderId);
      const queue = queues.get(id) ?? [];
      if (queue.length >= MAX_REPLIES) {
        const text = 'The AI has several questions waiting here. Ask again in a moment.';
        tellAsker(id, askedBy, { code: 'AI_ANSWERING', message: text });
        return;
      }
      const reply = createReply({
        ...{ question: toQuote(message), askedBy, isWaiting: queue.length > 0 },
        ...{ isCancelled: false, reason: null },
      });
      queue.push(reply);
      tellAll(id, 'started', { reply: toView(reply) });
      if (reply.isWaiting) return;
      queues.set(id, queue);
      const finished = run(id, queue).finally(() => running.delete(finished));
      running.add(finished);
    },

    /** What is being answered in a chat. Only for people who are in it. */
    list: (id) => (queues.get(id) ?? []).map(toView),

    /** The person who asked can stop an answer, and so can the admins of a group. */
    async stop(userId, id, replyId) {
      const { member } = await findForMember(id, userId);
      const queue = queues.get(id) ?? [];
      const reply = queue.find((one) => one.id === replyId);
      if (!reply) return;
      if (!sameId(reply.askedBy, userId) && !isAdmin(member)) {
        throw new AppError(403, 'NOT_YOUR_QUESTION', 'Only the person who asked can stop this');
      }
      reply.isStopped = true;
      reply.stop.abort();
      if (reply.isWaiting) {
        queue.splice(queue.indexOf(reply), 1);
        tellAll(id, 'ended', { replyId });
      }
    },

    /**
     * Called after a change to a chat, before anyone is told. An answer may hold what was said
     * before someone joined, so it must not reach them. Nor may AI go on once it is turned off.
     */
    chatChanged({ conversation, joined = [] }) {
      const isOff = !conversation.ai?.isOn;
      if (!isOff && joined.length === 0) return;
      const text = 'Someone joined, so the AI stopped its answer. Ask again.';
      for (const reply of queues.get(String(conversation._id)) ?? []) {
        reply.isCancelled = true;
        reply.reason = isOff ? null : { code: 'MEMBERS_CHANGED', message: text };
        reply.stop.abort();
      }
    },

    /** Before the server stops: stores what there is. */
    async close() {
      isClosed = true;
      for (const queue of queues.values()) {
        queue.splice(1);
        queue[0].stop.abort();
      }
      await Promise.all(running);
    },
  };
}
