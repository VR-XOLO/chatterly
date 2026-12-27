import mongoose from 'mongoose';
import { AppError } from '../../../utils/AppError.js';
import {
  countForward,
  editText,
  eraseMessage,
  findMessageById,
  hideMessage,
  isAiMessage,
  isFileUsed,
  setReaction,
  toMessageView,
  toPreview,
} from '../../message/services/message.service.js';
import { Conversation } from '../models/conversation.model.js';
import { Member } from '../models/member.model.js';
import { findForMember, sameId } from './conversation.store.js';

const EDIT_WINDOW_MS = 15 * 60_000;
const DELETE_WINDOW_MS = 48 * 60 * 60_000;

const notFound = () => new AppError(404, 'MESSAGE_NOT_FOUND', 'This message does not exist');
const isWithin = ({ createdAt }, ms) => Date.now() - createdAt.getTime() < ms;

/** What people can do with a message that is already sent. */
export function createActionService({ announcer, uploads, writeOnce }) {
  /** Returns { message, conversation, member }, or fails when this person cannot see it. */
  async function findVisible(userId, messageId) {
    const message = await findMessageById(messageId);
    if (!message) throw notFound();
    const found = await findForMember(message.conversationId, userId).catch((err) => {
      // Whether a message exists is nobody else's business.
      throw err instanceof AppError ? notFound() : err;
    });
    if (message.seq < found.member.joinedSeq || message.type === 'system') throw notFound();
    return { message, ...found };
  }

  const requireAccepted = ({ request }) => {
    if (request.status !== 'accepted') {
      throw new AppError(409, 'REQUEST_PENDING', 'Accept the request first');
    }
  };

  const requireSender = (message, userId) => {
    if (!sameId(message.senderId, userId)) {
      throw new AppError(403, 'NOT_YOUR_MESSAGE', 'You can only do this with your own messages');
    }
  };

  /**
   * Changes the content of a message. The chat is always written as well: a reply being stored
   * at the same moment writes it too, so MongoDB runs one after the other, and the reply cannot
   * keep a quote of what was just deleted.
   */
  async function changeContent(message, lastMessageFields, work) {
    const id = message.conversationId;
    const conversation = await mongoose.connection.transaction(async (session) => {
      const current = await findMessageById(message._id, session);
      if (current.deletedAt) throw notFound();
      await work(session, current);
      await Conversation.updateOne({ _id: id }, { updatedAt: new Date() }, { session });
      return Conversation.findOneAndUpdate(
        { _id: id, 'lastMessage.seq': message.seq },
        lastMessageFields,
        { session, returnDocument: 'after' },
      );
    });
    await announcer.messageChanged(id, message._id);
    // Null unless it is the message that the chat list shows.
    if (conversation) await announcer.changed(conversation, () => 'conversation:updated');
  }

  const viewOf = async (messageId, userId) =>
    toMessageView(await findMessageById(messageId), userId);

  return {
    async edit(userId, messageId, text) {
      const { message } = await findVisible(userId, messageId);
      requireSender(message, userId);
      if (isAiMessage(message)) {
        throw new AppError(403, 'NOT_EDITABLE', 'Answers of the AI cannot be edited');
      }
      if (message.isForwarded) {
        throw new AppError(403, 'NOT_EDITABLE', 'Forwarded messages cannot be edited');
      }
      if (!isWithin(message, EDIT_WINDOW_MS)) {
        throw new AppError(403, 'TOO_LATE', 'Messages can be edited for 15 minutes');
      }
      if (text === '' && message.attachments.length === 0) {
        throw new AppError(400, 'EMPTY_MESSAGE', 'Write a message, or delete it instead');
      }
      if (text !== message.text || message.deletedAt) {
        await changeContent(message, { 'lastMessage.text': toPreview(text) }, (session) =>
          editText(messageId, text, session),
        );
      }
      return viewOf(messageId, userId);
    },

    async deleteForEveryone(userId, messageId) {
      const { message } = await findVisible(userId, messageId);
      requireSender(message, userId);
      if (!message.deletedAt) {
        if (!isWithin(message, DELETE_WINDOW_MS)) {
          throw new AppError(403, 'TOO_LATE', 'Messages can be deleted for everyone for 48 hours');
        }
        const empty = {
          'lastMessage.text': '',
          'lastMessage.attachments': [],
          'lastMessage.isDeleted': true,
        };
        await changeContent(message, empty, (session) => eraseMessage(messageId, session));
        // Forwarded copies point to the same files.
        const files = message.attachments.filter(({ kind }) => kind !== 'gif');
        const isUsed = await Promise.all(files.map((file) => isFileUsed(file.publicId)));
        await uploads.discard(
          userId,
          files.filter((_, index) => !isUsed[index]),
        );
      }
      return viewOf(messageId, userId);
    },

    async deleteForMe(userId, messageId) {
      const { message } = await findVisible(userId, messageId);
      await hideMessage(messageId, userId);
      await Member.updateOne(
        { conversationId: message.conversationId, userId },
        { $max: { hiddenSeq: message.seq } },
      );
      const view = await viewOf(messageId, userId);
      announcer.messageHidden(userId, view);
      return view;
    },

    /** One reaction per person. A new one replaces the old one, and null removes it. */
    async react(userId, messageId, emoji) {
      const { message, conversation } = await findVisible(userId, messageId);
      requireAccepted(conversation);
      if (message.deletedAt) throw notFound();
      await setReaction(messageId, userId, emoji);
      await announcer.messageChanged(message.conversationId, messageId);
      return viewOf(messageId, userId);
    },

    /** Sends a copy to each chat. Repeating the request is safe, as with any message. */
    async forward(userId, messageId, targets) {
      const { message } = await findVisible(userId, messageId);
      if (message.deletedAt) throw notFound();
      // The copy would look like the words of a person.
      if (isAiMessage(message)) {
        throw new AppError(403, 'NOT_FORWARDABLE', 'Answers of the AI cannot be forwarded');
      }
      // Checked before the first one is sent, so that a wrong chat does not stop it halfway.
      for (const { conversationId } of targets) {
        requireAccepted((await findForMember(conversationId, userId)).conversation);
      }
      const conversations = [];
      for (const { conversationId, clientId } of targets) {
        const sent = await writeOnce(userId, conversationId, clientId, {
          async build(_prepared, { session }) {
            const source = await findMessageById(messageId, session);
            if (source.deletedAt) throw notFound();
            await countForward(messageId, session);
            return { text: source.text, attachments: source.attachments, isForwarded: true };
          },
        });
        conversations.push(sent.conversation);
      }
      return conversations;
    },
  };
}
