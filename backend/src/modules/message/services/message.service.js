import { Message } from '../models/message.model.js';

const PAGE_SIZE = 50;
const CATCH_UP_LIMIT = 200;
// A change gets its date slightly before it is stored, so look back a little further.
const OVERLAP_MS = 10_000;

/** Stands in for a user id, so that nobody mistakes an answer for the words of who asked. */
export const AI_SENDER = 'ai';
export const isAiMessage = ({ type }) => type === 'ai';

/** "system" says what happened: { event, userIds?, name? }. */
export const toSystemView = ({ event, userIds, name }) => ({
  event,
  userIds: (userIds ?? []).map(String),
  name,
});

const toAttachmentView = ({
  kind,
  name,
  bytes,
  format,
  url,
  width,
  height,
  viewUrl,
  thumbUrl,
  duration,
  peaks,
}) => ({
  ...{ kind, name, bytes, format, url },
  ...(kind === 'voice' && { duration, peaks }),
  ...(['image', 'gif'].includes(kind) && { width, height, viewUrl, thumbUrl }),
});

export const toQuoteView = ({ messageId, seq, senderId, isAi, text, attachments, isDeleted }) => ({
  id: String(messageId),
  seq,
  senderId: isAi ? AI_SENDER : String(senderId),
  text,
  attachments: attachments ?? [],
  isDeleted: Boolean(isDeleted),
});

/**
 * What a member sees. Pass who it is for, because people can delete messages for themselves.
 * Those keep their number, so that browsers can still tell when something is missing.
 */
export function toMessageView(message, userId) {
  const base = {
    id: String(message._id),
    conversationId: String(message.conversationId),
    seq: message.seq,
    senderId: isAiMessage(message) ? AI_SENDER : String(message.senderId),
    ...(isAiMessage(message) && { askedBy: String(message.senderId) }),
    clientId: message.clientId,
    type: message.type,
    text: '',
    attachments: [],
    reactions: [],
    createdAt: message.createdAt,
    updatedAt: message.updatedAt,
  };
  if (userId && message.hiddenFor?.some((id) => String(id) === String(userId))) {
    return { ...base, isHidden: true };
  }
  if (message.deletedAt) return { ...base, deletedAt: message.deletedAt };
  return {
    ...base,
    text: message.text,
    attachments: (message.attachments ?? []).map(toAttachmentView),
    reactions: (message.reactions ?? []).map(({ userId: by, emoji }) => ({
      userId: String(by),
      emoji,
    })),
    ...(isAiMessage(message) && { aiStatus: message.aiStatus }),
    ...(message.type === 'system' && { system: toSystemView(message.system) }),
    ...(message.replyTo && { replyTo: toQuoteView(message.replyTo) }),
    ...(message.isForwarded && { isForwarded: true }),
    ...(message.editedAt && { editedAt: message.editedAt }),
  };
}

export const findMessageById = (id, session = null) => Message.findById(id).session(session).lean();

export const findByClientId = (senderId, clientId) => Message.findOne({ senderId, clientId });

/** Runs inside the transaction that raised the conversation's seq. */
export async function insertMessage(fields, session) {
  const [message] = await Message.create([fields], { session });
  return message;
}

/**
 * One page, oldest first, ending just before the given seq or at the newest message. Nothing
 * from before the reader joined.
 */
export async function listMessages(
  conversationId,
  { before, joinedSeq, userId, limit = PAGE_SIZE },
) {
  const found = await Message.find({
    conversationId,
    seq: { $gte: joinedSeq, ...(before !== undefined && { $lt: before }) },
  })
    .sort({ seq: -1 })
    .limit(limit + 1)
    .lean();
  return {
    messages: found
      .slice(0, limit)
      .reverse()
      .map((m) => toMessageView(m, userId)),
    hasOlder: found.length > limit,
  };
}

/**
 * Everything new after a seq, plus older messages that changed since a date. After a long
 * absence that is too much to send. isComplete is then false, and the browser starts over
 * with the newest page.
 */
export async function listMissed(conversationId, { after, changedSince, joinedSeq, userId }) {
  const missed = [{ seq: { $gt: after } }];
  if (changedSince) {
    missed.push({ updatedAt: { $gt: new Date(new Date(changedSince).getTime() - OVERLAP_MS) } });
  }
  const found = await Message.find({ conversationId, seq: { $gte: joinedSeq }, $or: missed })
    .sort({ seq: 1 })
    .limit(CATCH_UP_LIMIT + 1)
    .lean();
  const isComplete = found.length <= CATCH_UP_LIMIT;
  return { messages: isComplete ? found.map((m) => toMessageView(m, userId)) : [], isComplete };
}

/**
 * The newest texts after one number up to another that AI may read for this person, oldest first.
 * fromSeq is where reading may begin at all. A quote is a copy of an older message, so it is left
 * out when its original is from before that.
 */
export async function listForAi(
  conversationId,
  { fromSeq, after = 0, upTo = Infinity, userId, count },
) {
  const found = await Message.find({
    conversationId,
    seq: { $gte: Math.max(fromSeq, after + 1), $lte: upTo },
    type: { $in: ['text', 'ai'] },
    text: { $ne: '' },
    deletedAt: null,
    hiddenFor: { $ne: userId },
  })
    .sort({ seq: -1 })
    .limit(count)
    .lean();
  return found.reverse().map(({ type, seq, senderId, text, createdAt, replyTo }) => ({
    ...{ seq, senderId: type === 'ai' ? AI_SENDER : String(senderId), text, createdAt },
    ...(replyTo?.text &&
      replyTo.seq >= fromSeq && {
        quote: {
          senderId: replyTo.isAi ? AI_SENDER : String(replyTo.senderId),
          text: replyTo.text,
        },
      }),
  }));
}

const SHARED_PAGE_SIZE = 30;

/**
 * The photos or files of a conversation, newest first, counted in messages. Pass nextBefore as
 * before to get more. It is null at the end.
 */
export async function listShared(conversationId, { kind, before, joinedSeq, userId }) {
  const found = await Message.find({
    conversationId,
    'attachments.kind': kind,
    hiddenFor: { $ne: userId },
    seq: { $gte: joinedSeq, ...(before !== undefined && { $lt: before }) },
  })
    .sort({ seq: -1 })
    .limit(SHARED_PAGE_SIZE + 1)
    .lean();
  const page = found.slice(0, SHARED_PAGE_SIZE);
  return {
    items: page.flatMap(({ _id, attachments, senderId, createdAt }) =>
      attachments
        .map((attachment, index) => ({
          id: `${_id}:${index}`,
          ...toAttachmentView(attachment),
          senderId: String(senderId),
          createdAt,
        }))
        .filter((item) => item.kind === kind),
    ),
    nextBefore: found.length > SHARED_PAGE_SIZE ? page.at(-1).seq : null,
  };
}

// Quotes and the chat list show one or two lines.
const PREVIEW_LENGTH = 200;
export const toPreview = (text = '') => Array.from(text).slice(0, PREVIEW_LENGTH).join('');
export const toFileNames = (attachments = []) =>
  attachments.map(({ kind, name }) => ({ kind, name }));

/** The copy of a message that goes into a reply. */
export const toQuote = ({ _id, type, seq, senderId, text, attachments, deletedAt }) => ({
  messageId: _id,
  seq,
  senderId,
  text: toPreview(text),
  attachments: toFileNames(attachments),
  isDeleted: Boolean(deletedAt),
  ...(type === 'ai' && { isAi: true }),
});

/** Replies are changed too, so nobody keeps reading the old text in a quote. */
const updateQuotes = (messageId, fields, session) =>
  Message.updateMany({ 'replyTo.messageId': messageId }, { $set: fields }, { session });

export async function editText(messageId, text, session) {
  await Message.updateOne({ _id: messageId }, { text, editedAt: new Date() }, { session });
  await updateQuotes(messageId, { 'replyTo.text': toPreview(text) }, session);
}

export async function eraseMessage(messageId, session) {
  await Message.updateOne(
    { _id: messageId },
    {
      $set: { text: '', attachments: [], reactions: [], deletedAt: new Date() },
      $unset: { replyTo: 1, editedAt: 1, isForwarded: 1 },
    },
    { session },
  );
  await updateQuotes(
    messageId,
    { 'replyTo.text': '', 'replyTo.attachments': [], 'replyTo.isDeleted': true },
    session,
  );
}

export const hideMessage = (messageId, userId) =>
  Message.updateOne({ _id: messageId }, { $addToSet: { hiddenFor: userId } });

/** Sets, changes or, with null, removes the one reaction of a person. */
export async function setReaction(messageId, userId, emoji) {
  const message = { _id: messageId, deletedAt: null };
  if (!emoji) {
    await Message.updateOne(message, { $pull: { reactions: { userId } } });
    return;
  }
  const changed = await Message.updateOne(
    { ...message, 'reactions.userId': userId },
    { $set: { 'reactions.$.emoji': emoji } },
  );
  if (changed.matchedCount === 0) {
    // The condition keeps two requests at once from adding two reactions.
    await Message.updateOne(
      { ...message, 'reactions.userId': { $ne: userId } },
      { $push: { reactions: { userId, emoji } } },
    );
  }
}

export const countForward = (messageId, session) =>
  Message.updateOne(
    { _id: messageId },
    { $inc: { forwardCount: 1 } },
    { session, timestamps: false },
  );

export const isFileUsed = async (publicId) =>
  Boolean(await Message.exists({ 'attachments.publicId': publicId }));
