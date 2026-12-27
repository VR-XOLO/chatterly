import mongoose from 'mongoose';
import { AppError } from '../../../utils/AppError.js';
import {
  findByClientId,
  findMessageById,
  listMessages,
  listMissed,
  listShared,
  toMessageView,
  toQuote,
} from '../../message/services/message.service.js';
import {
  findUserById,
  findUsersByIds,
  saveLastSeen,
  toPublicUser,
} from '../../user/services/user.service.js';
import { Conversation } from '../models/conversation.model.js';
import { Member } from '../models/member.model.js';
import {
  activeMembers,
  addMessage,
  directKeyOf,
  findForMember,
  isHiddenFrom,
  listConversationIds,
  notFound,
  sameId,
} from './conversation.store.js';
import { otherIn, reachedByOthers } from './conversation.view.js';

const PAGE_SIZE = 30;
const DUPLICATE_KEY = 11000;

const clientIdUsed = () =>
  new AppError(409, 'CLIENT_ID_USED', 'This message id was used in another chat');

/** Writes into a chat that exists. Returns { conversation, message, change }. */
async function writeExisting(existing, message) {
  // Checked inside the transaction, so nobody can write while they are being removed.
  const { senderId, session } = message;
  if (
    !(await Member.exists({ conversationId: existing._id, userId: senderId, leftAt: null }).session(
      session,
    ))
  ) {
    throw notFound();
  }
  const { status, requestedBy } = existing.request;
  const isAccepted = status === 'accepted';
  if (!isAccepted && sameId(requestedBy, senderId)) {
    throw new AppError(
      409,
      'REQUEST_PENDING',
      'You can send more once your request has been accepted',
    );
  }
  // Writing to someone whose request is waiting, or was declined earlier, accepts it.
  if (!isAccepted) {
    await Conversation.updateOne(
      { _id: existing._id },
      { 'request.status': 'accepted' },
      { session },
    );
  }
  const written = await addMessage({ ...message, conversationId: existing._id });
  return { ...written, change: isAccepted ? 'message' : 'accepted' };
}

/** Like writeExisting, and creates the chat first if needed. The change is then "created". */
async function writeDirect({ senderId, userId, clientId, text }, session) {
  const directKey = directKeyOf(senderId, userId);
  const existing = await Conversation.findOne({ directKey }).session(session);
  const message = { senderId, clientId, text, session };

  if (!existing) {
    const [created] = await Conversation.create(
      [
        {
          type: 'direct',
          directKey,
          request: { status: 'pending', requestedBy: senderId },
          lastMessageAt: new Date(),
        },
      ],
      { session },
    );
    await Member.create(
      [senderId, userId].map((id) => ({ conversationId: created._id, userId: id })),
      { session, ordered: true },
    );
    const written = await addMessage({ ...message, conversationId: created._id });
    return { ...written, change: 'created' };
  }

  return writeExisting(existing, message);
}

export function createConversationService({
  realtime,
  announcer,
  views,
  uploads,
  onMessage = () => {},
}) {
  const { toViews, toView } = views;

  /** Tells everyone in the chat about a stored message. */
  const announceMessage = ({ conversation, message, change }) =>
    announcer.messagesAdded({
      conversation,
      messages: [message],
      joined: change === 'created' ? conversation.directKey.split(':') : [],
      eventFor(userId) {
        const forOther = { created: 'request:new', accepted: 'request:accepted' }[change];
        return (!sameId(userId, message.senderId) && forOther) || 'conversation:updated';
      },
    });

  /** Moves someone's positions forward, never back, and shows the others how far they are. */
  async function raisePosition(userId, id, seq, fields) {
    const { conversation } = await findForMember(id, userId);
    const upTo = Math.min(seq, conversation.lastSeq);
    const before = await Member.findOneAndUpdate(
      { conversationId: id, userId, leftAt: null },
      { $max: Object.fromEntries(fields.map((field) => [field, upTo])) },
      { returnDocument: 'before' },
    ).lean();
    if (!before) throw notFound();
    const isNew = fields.some((field) => before[field] < upTo);
    if (isNew && conversation.request.status === 'accepted') {
      const members = await activeMembers(id).lean();
      const earlier = members.map((m) => (sameId(m.userId, userId) ? before : m));
      for (const { userId: other } of members) {
        // In a group, most positions change nothing, because someone else is further behind.
        const old = reachedByOthers(earlier, other);
        const now = reachedByOthers(members, other);
        if (now.deliveredSeq > old.deliveredSeq || now.readSeq > old.readSeq) {
          realtime.toUser(String(other), 'receipt:updated', { id, ...now });
        }
      }
    }
    return Math.max(before.lastReadSeq, fields.includes('lastReadSeq') ? upTo : 0);
  }

  /**
   * Stores a message once, however often the same send arrives. prepare runs before the
   * transaction, and only for a new message. build returns the content, inside of it. onStored
   * runs once, after everyone has been told.
   */
  async function writeOnce(senderId, id, clientId, { prepare, build, onStored }) {
    const { member } = await findForMember(id, senderId);

    const findRepeat = async () => {
      const message = await findByClientId(senderId, clientId);
      if (!message) return null;
      if (!sameId(message.conversationId, id)) {
        throw clientIdUsed();
      }
      return { message, conversation: await Conversation.findById(id) };
    };

    let result = await findRepeat();
    if (!result) {
      try {
        const prepared = await prepare?.();
        result = await mongoose.connection.transaction(async (session) => {
          const content = await build(prepared, { session, member });
          const existing = await Conversation.findById(id).session(session);
          return writeExisting(existing, { senderId, clientId, ...content, session });
        });
        await announceMessage(result);
        onStored?.(result);
      } catch (err) {
        // The same send arrived twice at once, and the other copy won.
        const isRepeat = err.code === DUPLICATE_KEY || err.code === 'UPLOAD_NOT_FOUND';
        result = isRepeat ? await findRepeat() : null;
        if (!result) throw err;
      }
    }
    return {
      message: toMessageView(result.message, senderId),
      conversation: await toView(result.conversation, senderId),
    };
  }

  async function quote(messageId, conversationId, { joinedSeq }, session) {
    const source = await findMessageById(messageId, session);
    const isHere = source && sameId(source.conversationId, conversationId);
    if (!isHere || !['text', 'ai'].includes(source.type) || source.seq < joinedSeq) {
      throw new AppError(404, 'MESSAGE_NOT_FOUND', 'The message you reply to does not exist');
    }
    return toQuote(source);
  }

  return {
    async list(userId, { filter, cursor }) {
      const mine = { 'request.requestedBy': userId };
      const others = { 'request.requestedBy': { $ne: userId } };
      const query = {
        _id: { $in: await listConversationIds(userId) },
        ...(filter === 'requests'
          ? { ...others, 'request.status': 'pending' }
          : { $or: [{ 'request.status': 'accepted' }, mine] }),
      };
      if (cursor) {
        const [time, id] = cursor.split('_');
        const at = new Date(Number(time));
        query.$and = [
          { $or: [{ lastMessageAt: { $lt: at } }, { lastMessageAt: at, _id: { $lt: id } }] },
        ];
      }

      const found = await Conversation.find(query)
        .sort({ lastMessageAt: -1, _id: -1 })
        .limit(PAGE_SIZE + 1);
      const page = found.slice(0, PAGE_SIZE);
      const last = page.at(-1);
      return {
        conversations: await toViews(page, userId),
        nextCursor: found.length > PAGE_SIZE ? `${last.lastMessageAt.getTime()}_${last._id}` : null,
      };
    },

    async get(userId, id) {
      return toView((await findForMember(id, userId)).conversation, userId);
    },

    /** The chat with one person, or null when there is none to show. */
    async findDirect(userId, otherId) {
      const found = await Conversation.findOne({ directKey: directKeyOf(userId, otherId) });
      return found && !isHiddenFrom(found, userId) ? toView(found, userId) : null;
    },

    async startDirect(senderId, { userId, clientId, text }) {
      if (sameId(senderId, userId)) {
        throw new AppError(400, 'OWN_ACCOUNT', 'You cannot start a chat with yourself');
      }
      if (!(await findUserById(userId))) {
        throw new AppError(404, 'USER_NOT_FOUND', 'This person no longer has an account');
      }

      const run = () =>
        mongoose.connection.transaction((session) =>
          writeDirect({ senderId, userId, clientId, text }, session),
        );
      const findRepeat = async () => {
        const sent = await findByClientId(senderId, clientId);
        if (!sent) return null;
        const chat = await Conversation.findById(sent.conversationId);
        // It could be a group this person is no longer in.
        if (chat.directKey !== directKeyOf(senderId, userId)) throw clientIdUsed();
        return toView(chat, senderId);
      };

      const repeat = await findRepeat();
      if (repeat) return repeat;

      let result;
      try {
        result = await run();
      } catch (err) {
        // The same request may have arrived twice, and the other copy finished first.
        const stored = await findRepeat();
        if (stored) return stored;
        // Both people wrote at once. The chat exists now, so the second try finds it.
        if (err.code !== DUPLICATE_KEY) throw err;
        result = await run();
      }

      await announceMessage(result);
      return toView(result.conversation, senderId);
    },

    async listMessages(userId, id, query) {
      const { joinedSeq } = (await findForMember(id, userId)).member;
      const find = query.after === undefined ? listMessages : listMissed;
      return find(id, { ...query, joinedSeq, userId });
    },

    async listShared(userId, id, query) {
      const { joinedSeq } = (await findForMember(id, userId)).member;
      return listShared(id, { ...query, joinedSeq, userId });
    },

    sendMessage: (senderId, id, { clientId, text, attachments: items, gif, replyToId }) =>
      writeOnce(senderId, id, clientId, {
        prepare: () => uploads.prepare(senderId, items),
        async build(files, { session, member }) {
          await uploads.claim(
            files.map((file) => file.publicId),
            session,
          );
          const replyTo = replyToId && (await quote(replyToId, id, member, session));
          const attachments = gif ? [{ ...gif, kind: 'gif', format: 'webp' }] : files;
          return { text, attachments, replyTo };
        },
        onStored: onMessage,
      }),
    writeOnce,

    async markRead(userId, id, seq) {
      const lastReadSeq = await raisePosition(userId, id, seq, ['lastReadSeq', 'lastDeliveredSeq']);
      // For the same person's other tabs and devices.
      realtime.toUser(userId, 'conversation:read', { id, lastReadSeq });
      return lastReadSeq;
    },

    /** Someone's browser has these messages, whether or not they were looked at. */
    async markDelivered(userId, id, seq) {
      await raisePosition(userId, id, seq, ['lastDeliveredSeq']);
    },

    /** The name to show while this person types, or null when nobody may know yet. */
    async getTypingName(userId, id) {
      const { conversation } = await findForMember(id, userId);
      return conversation.request.status === 'accepted' ? (await findUserById(userId)).name : null;
    },
    typingStarted: (userId, id, name) =>
      realtime.toOthers(userId, id, 'typing:start', { id, userId, name }),
    typingStopped: (userId, id) => realtime.toOthers(userId, id, 'typing:stop', { id, userId }),

    /** Who received and read a message. Only its sender may know. */
    async listReceipts(userId, messageId) {
      const message = await findMessageById(messageId);
      if (!message || message.deletedAt) {
        throw new AppError(404, 'MESSAGE_NOT_FOUND', 'This message does not exist');
      }
      const { conversation } = await findForMember(message.conversationId, userId);
      if (!sameId(message.senderId, userId) || message.type !== 'text') {
        throw new AppError(403, 'NOT_YOUR_MESSAGE', 'You can only see this for your own messages');
      }
      const isAccepted = conversation.request.status === 'accepted';
      const members = (await activeMembers(conversation._id).lean()).filter(
        (m) => !sameId(m.userId, userId) && (m.joinedSeq ?? 1) <= message.seq,
      );
      const people = await findUsersByIds(members.map((m) => m.userId));
      const receipts = { read: [], delivered: [], sent: [] };
      for (const member of members) {
        const person = people.find((p) => sameId(p._id, member.userId));
        if (!person) continue;
        const hasReached = (field) => isAccepted && member[field] >= message.seq;
        const state = hasReached('lastReadSeq')
          ? 'read'
          : hasReached('lastDeliveredSeq')
            ? 'delivered'
            : 'sent';
        receipts[state].push(toPublicUser(person));
      }
      return receipts;
    },

    /** Saves when someone was here, and tells the people they chat with. */
    async presenceChanged(userId, presence) {
      await saveLastSeen(userId, presence.since);
      const chats = await Conversation.find(
        {
          _id: { $in: await listConversationIds(userId) },
          type: 'direct',
          'request.status': 'accepted',
        },
        'directKey',
      ).lean();
      for (const chat of chats) {
        realtime.toUser(otherIn(chat, userId), 'presence:updated', { userId, presence });
      }
    },

    async accept(userId, id) {
      const { conversation: current } = await findForMember(id, userId);
      if (current.request.status === 'accepted') return toView(current, userId);

      const conversation = await Conversation.findOneAndUpdate(
        { _id: id, 'request.status': 'pending', 'request.requestedBy': { $ne: userId } },
        { 'request.status': 'accepted' },
        { returnDocument: 'after' },
      );
      if (!conversation) {
        throw new AppError(403, 'NOT_YOURS_TO_ANSWER', 'Only the other person can accept this');
      }
      await announcer.changed(conversation, (memberId) =>
        sameId(memberId, userId) ? 'conversation:updated' : 'request:accepted',
      );
      return toView(conversation, userId);
    },

    async decline(userId, id) {
      const result = await Conversation.updateOne(
        {
          _id: (await findForMember(id, userId)).conversation._id,
          'request.status': 'pending',
          'request.requestedBy': { $ne: userId },
        },
        { 'request.status': 'declined' },
        // Nothing the sender can see may change, not even this date.
        { timestamps: false },
      );
      if (result.modifiedCount === 0) {
        throw new AppError(409, 'NOT_PENDING', 'This request can no longer be declined');
      }
      realtime.toUser(userId, 'conversation:removed', { id });
    },
  };
}
