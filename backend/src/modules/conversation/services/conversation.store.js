import { AppError } from '../../../utils/AppError.js';
import { insertMessage, toFileNames, toPreview } from '../../message/services/message.service.js';
import { Conversation } from '../models/conversation.model.js';
import { Member } from '../models/member.model.js';

export const sameId = (a, b) => String(a) === String(b);
export const directKeyOf = (a, b) => [String(a), String(b)].sort().join(':');

export const notFound = () =>
  new AppError(404, 'CONVERSATION_NOT_FOUND', 'This chat does not exist');

/** A person who declined a request no longer sees it. */
export const isHiddenFrom = ({ request }, userId) =>
  request.status === 'declined' && !sameId(request.requestedBy, userId);

export const listConversationIds = async (userId) =>
  (await Member.find({ userId, leftAt: null }, 'conversationId').lean()).map((m) =>
    String(m.conversationId),
  );

/** Everyone in the chat now, longest-standing first. */
export const activeMembers = (conversationId, session = null) =>
  Member.find({ conversationId, leftAt: null }).sort({ joinedAt: 1, _id: 1 }).session(session);

/** Returns { conversation, member }, or fails as if the chat did not exist. */
export async function findForMember(id, userId) {
  const member = await Member.findOne({ conversationId: id, userId, leftAt: null });
  const conversation = member && (await Conversation.findById(id));
  if (!conversation || isHiddenFrom(conversation, userId)) throw notFound();
  return { conversation, member };
}

/**
 * Raises seq and stores the message together, so there are no gaps and no doubles. Because
 * every change to a chat goes through here, two changes at once cannot both see the old state.
 * With an aiStatus it is an answer of the AI, and senderId is the person who asked.
 */
export async function addMessage({
  conversationId,
  senderId,
  clientId,
  text = '',
  attachments = [],
  replyTo,
  isForwarded,
  system,
  aiStatus,
  session,
}) {
  const { lastSeq: seq } = await Conversation.findByIdAndUpdate(
    conversationId,
    { $inc: { lastSeq: 1 } },
    { session, returnDocument: 'after' },
  );
  const type = (system && 'system') || (aiStatus && 'ai') || 'text';
  const content = {
    system: { type, system },
    ai: { type, text, replyTo, aiStatus },
    text: { type, text, attachments, replyTo, isForwarded },
  }[type];
  const message = await insertMessage(
    { conversationId, seq, senderId, clientId, ...content },
    session,
  );
  // Whoever writes has read the chat. That says nothing about someone the AI answers.
  if (type !== 'ai') {
    await Member.updateOne(
      { conversationId, userId: senderId },
      { $max: { lastReadSeq: seq, lastDeliveredSeq: seq } },
      { session },
    );
  }
  const { createdAt } = message;
  const preview = {
    type,
    text: toPreview(text),
    attachments: toFileNames(attachments),
    system,
  };
  const conversation = await Conversation.findByIdAndUpdate(
    conversationId,
    { lastMessage: { seq, senderId, ...preview, createdAt }, lastMessageAt: createdAt },
    { session, returnDocument: 'after' },
  );
  return { conversation, message };
}
