import { AppError } from '../../../utils/AppError.js';
import { AI_SENDER, listForAi } from '../../message/services/message.service.js';
import { findUsersByIds } from '../../user/services/user.service.js';
import { Conversation } from '../models/conversation.model.js';
import { isAdmin } from './conversation.change.js';
import { activeMembers, findForMember } from './conversation.store.js';

const DEFAULT_COUNT = 50;

/** Decides what AI may read. No other code hands messages of a chat to the model. */
export function createAiAccessService({ change, views, isAiAvailable }) {
  function checkSwitch({ conversation, me }) {
    if (conversation.request.status !== 'accepted') {
      throw new AppError(403, 'REQUEST_PENDING', 'This chat has not been accepted yet');
    }
    if (conversation.type === 'group' && !isAdmin(me)) {
      throw new AppError(403, 'ADMINS_ONLY', 'Only admins of this group can do this');
    }
  }

  /** The chat and this person's place in it. Fails when AI is off there. */
  async function check(userId, id) {
    const found = await findForMember(id, userId);
    if (!found.conversation.ai?.isOn) {
      throw new AppError(403, 'AI_OFF', 'AI is turned off in this chat');
    }
    return found;
  }

  return {
    check,

    /** The names of everyone in the chat now, sorted. Call it after check or read. */
    async listNames(id) {
      const members = await activeMembers(id).lean();
      const people = await findUsersByIds(members.map((member) => member.userId));
      return people.map((person) => person.name).sort();
    },

    async setSwitch(userId, id, isOn) {
      if (isOn && !isAiAvailable) {
        throw new AppError(503, 'AI_UNAVAILABLE', 'AI is not available right now.');
      }
      const result = await change(userId, id, checkSwitch, async (current) => {
        const { conversation, say, session } = current;
        if (Boolean(conversation.ai?.isOn) === isOn) return;
        const ai = { isOn, changedBy: userId };
        await Conversation.updateOne({ _id: id }, { ai }, { session });
        const seq = await say({ event: isOn ? 'aiOn' : 'aiOff' });
        // Every time it is turned on, reading starts over from here.
        if (isOn) {
          await Conversation.updateOne({ _id: id }, { ai: { ...ai, fromSeq: seq } }, { session });
        }
      });
      const conversation = await Conversation.findById(result.conversation._id).lean();
      return views.toView(conversation, userId);
    },

    /**
     * The newest messages AI may read when this person asks, oldest first, as
     * { seq, senderId, isAi, name, text, createdAt, quote }. Fails when AI is off in the chat. Leaves out all
     * from before the switch or before the person joined, deleted messages, and all files. Use
     * isForEveryone when the whole chat sees the result: it then starts where the newest member
     * joined, so that nobody learns what they were not there for. after and upTo narrow it down.
     */
    async read(userId, id, { count = DEFAULT_COUNT, after, upTo, isForEveryone } = {}) {
      const { conversation, member } = await check(userId, id);
      const readers = isForEveryone ? await activeMembers(id).lean() : [member];
      const fromSeq = Math.max(conversation.ai.fromSeq, ...readers.map((m) => m.joinedSeq ?? 1));
      const messages = await listForAi(id, { fromSeq, after, upTo, userId, count });
      const ids = messages.flatMap(({ senderId, quote }) => [senderId, quote?.senderId]);
      const people = await findUsersByIds([
        ...new Set(ids.filter((one) => one && one !== AI_SENDER)),
      ]);
      const names = new Map(people.map((person) => [String(person._id), person.name]));
      names.set(AI_SENDER, 'AI');
      return messages.map(({ quote, ...message }) => ({
        ...message,
        ...(message.senderId === AI_SENDER && { isAi: true }),
        name: names.get(message.senderId),
        ...(quote && {
          quote: {
            ...(quote.senderId === AI_SENDER && { isAi: true }),
            name: names.get(quote.senderId),
            text: quote.text,
          },
        }),
      }));
    },
  };
}
