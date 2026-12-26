import { AppError } from '../../../utils/AppError.js';
import { createReply, NOT_SAVED, writeAnswer } from '../../ai/services/answer.js';
import { AssistantChat } from '../models/assistantChat.model.js';
import { Turn } from '../models/turn.model.js';
import { createMemory } from './memory.service.js';

const PAGE_SIZE = 20;
const MAX_OUTPUT_TOKENS = 2048;

const toView = (turn) => ({
  id: String(turn._id),
  seq: turn.seq,
  clientId: turn.clientId,
  question: turn.question,
  answer: turn.answer && { text: turn.answer.text, status: turn.answer.status },
  createdAt: turn.createdAt,
  updatedAt: turn.updatedAt,
});

/**
 * Everyone's own chat with the AI. Answers are written here and not in the request that asked, so
 * they go on when a browser loses its connection. All tabs of the person follow over the socket.
 */
export function createAssistantService({ ai, realtime, logger }) {
  const memory = createMemory({ ai, logger });
  /**
   * The answer being written for each person. In memory, because we run one server. Should it
   * stop, the question is left without an answer and can be asked again.
   */
  const replies = new Map();

  const tell = (userId, event, payload) => realtime.toUser(userId, `assistant:${event}`, payload);

  /** Takes the only place for an answer. Nothing may be awaited between the check and the set. */
  function claim(userId) {
    if (!ai.isAvailable) {
      throw new AppError(503, 'AI_UNAVAILABLE', 'AI is not available right now.');
    }
    if (replies.has(userId)) {
      throw new AppError(409, 'AI_ANSWERING', 'Wait for the answer, or stop it first.');
    }
    const reply = createReply();
    replies.set(userId, reply);
    return reply;
  }

  /** Writes the answer, stores it and tells the person's browsers. Never fails. */
  async function answer(userId, turn, reply) {
    let result = await writeAnswer({
      ...{ ai, logger, reply },
      buildRequest: async () => ({
        ...(await memory.build(userId, turn)),
        ...{ userId, purpose: 'assistant', maxOutputTokens: MAX_OUTPUT_TOKENS },
      }),
      onChunk: (chunk) => tell(userId, 'chunk', chunk),
    });
    let current = turn;
    try {
      // Half an answer must not replace a whole one from before.
      const isWorse = result.status === 'failed' && turn.answer;
      if (reply.text.trim() !== '' && !isWorse) {
        const stored = { text: reply.text, status: result.status };
        current =
          (await Turn.findByIdAndUpdate(
            turn._id,
            { answer: stored },
            { returnDocument: 'after' },
          ).lean()) ?? turn;
      }
    } catch (err) {
      logger.error({ err }, 'Could not store an answer');
      result = { status: 'failed', error: NOT_SAVED };
    }
    replies.delete(userId);
    tell(userId, 'ended', { replyId: reply.id, turn: toView(current), error: result.error });
    if (current.answer) memory.tidy(userId);
  }

  /** Runs find() while holding the place, then answers the turn it returns. */
  async function begin(userId, find) {
    const reply = claim(userId);
    let turn;
    try {
      turn = await find();
    } catch (err) {
      replies.delete(userId);
      throw err;
    }
    reply.turnId = String(turn._id);
    const started = { turn: toView(turn), replyId: reply.id };
    tell(userId, 'started', started);
    reply.finished = answer(userId, turn, reply);
    return started;
  }

  async function stop(userId, reply) {
    reply.isStopped = true;
    reply.stop.abort();
    await reply.finished;
  }

  const activeReply = (userId) => {
    const reply = replies.get(userId);
    return reply?.turnId ? { id: reply.id, turnId: reply.turnId, text: reply.text } : null;
  };

  return {
    /** The newest turns, or the ones before a seq, and the answer being written right now. */
    async list(userId, { before }) {
      const found = await Turn.find({ userId, ...(before && { seq: { $lt: before } }) })
        .sort({ seq: -1 })
        .limit(PAGE_SIZE + 1)
        .lean();
      return {
        turns: found.slice(0, PAGE_SIZE).reverse().map(toView),
        hasOlder: found.length > PAGE_SIZE,
        reply: activeReply(userId),
      };
    },

    /** Repeating it with the same clientId is safe, as with any message. */
    async ask(userId, { text, clientId }) {
      const known = await Turn.findOne({ userId, clientId }).lean();
      if (known) {
        const reply = activeReply(userId);
        return {
          turn: toView(known),
          replyId: reply?.turnId === String(known._id) ? reply.id : null,
        };
      }
      return begin(userId, async () => {
        const { lastSeq } = await AssistantChat.findOneAndUpdate(
          { userId },
          { $inc: { lastSeq: 1 } },
          { upsert: true, returnDocument: 'after' },
        );
        const turn = await Turn.create({ userId, clientId, seq: lastSeq, question: text });
        return turn.toObject();
      });
    },

    /** Answers the last question again. The old answer stays until there is a new one. */
    regenerate: (userId, turnId) =>
      begin(userId, async () => {
        const last = await Turn.findOne({ userId }).sort({ seq: -1 }).lean();
        if (!last || String(last._id) !== turnId) {
          throw new AppError(409, 'NOT_LAST', 'Only the last question can be answered again.');
        }
        return last;
      }),

    /** Keeps what was written so far. */
    async stop(userId, replyId) {
      const reply = replies.get(userId);
      if (reply?.id === replyId) await stop(userId, reply);
    },

    async clear(userId) {
      const reply = replies.get(userId);
      if (reply) await stop(userId, reply);
      memory.stop(userId);
      await Promise.all([Turn.deleteMany({ userId }), AssistantChat.deleteOne({ userId })]);
      tell(userId, 'cleared', {});
    },

    /** Before the server stops: stores what there is, while the database is still connected. */
    async close() {
      await Promise.all(
        [...replies.values()].map((reply) => {
          reply.stop.abort();
          return reply.finished;
        }),
      );
      await memory.close();
    },
  };
}
