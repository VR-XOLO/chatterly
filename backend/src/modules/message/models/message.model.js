import mongoose from 'mongoose';
import { ANSWER_STATUSES } from '../../ai/services/answer.js';

const { ObjectId } = mongoose.Schema.Types;

// A GIF stays with KLIPY, so there is no file of ours to name or to delete.
function isOurFile() {
  return this.kind !== 'gif';
}

const attachmentSchema = new mongoose.Schema(
  {
    kind: { type: String, enum: ['image', 'file', 'gif', 'voice'], required: true },
    publicId: { type: String, required: isOurFile },
    name: { type: String, required: true },
    bytes: { type: Number, required: isOurFile },
    format: { type: String, required: true },
    url: { type: String, required: true },
    // Images and GIFs only. The size lets the browser keep the space free while loading.
    width: Number,
    height: Number,
    viewUrl: String,
    // For a GIF, a picture that does not move.
    thumbUrl: String,
    // Voice messages only: seconds, and how loud each part is, from 0 to 100.
    duration: Number,
    peaks: { type: [Number], default: undefined },
  },
  { _id: false },
);

/** A short copy of the message that is answered, kept up to date when that one changes. */
const quoteSchema = new mongoose.Schema(
  {
    messageId: { type: ObjectId, required: true },
    seq: { type: Number, required: true },
    senderId: { type: ObjectId, required: true },
    text: { type: String, default: '' },
    attachments: { type: [Object], default: undefined },
    isDeleted: Boolean,
    isAi: Boolean,
  },
  { _id: false },
);

const messageSchema = new mongoose.Schema(
  {
    conversationId: { type: ObjectId, ref: 'Conversation', required: true },
    // Position in the conversation. Decides the order, never the clock.
    seq: { type: Number, required: true },
    // For an answer of the AI, the person who asked.
    senderId: { type: ObjectId, ref: 'User', required: true },
    // Made by the browser before sending, so a repeated request is recognised.
    clientId: { type: String, required: true },
    type: { type: String, enum: ['text', 'system', 'ai'], default: 'text' },
    text: {
      type: String,
      default: '',
      required() {
        return this.type === 'text' && this.attachments.length === 0 && !this.deletedAt;
      },
    },
    attachments: [attachmentSchema],
    replyTo: quoteSchema,
    // Only for answers of the AI.
    aiStatus: { type: String, enum: ANSWER_STATUSES },
    // One per person, in the order they came.
    reactions: [
      new mongoose.Schema(
        { userId: { type: ObjectId, required: true }, emoji: String },
        { _id: false },
      ),
    ],
    isForwarded: Boolean,
    // Raised by every forward. Makes a forward and a deletion at the same moment run in turn.
    forwardCount: Number,
    editedAt: Date,
    // The record stays, so numbers have no gaps. Its content is gone.
    deletedAt: Date,
    // People who deleted it only for themselves.
    hiddenFor: { type: [ObjectId], default: undefined },
    // What happened in a group. Stored as facts, so every reader gets their own sentence.
    system: {
      type: new mongoose.Schema(
        { event: String, userIds: { type: [ObjectId], default: undefined }, name: String },
        { _id: false },
      ),
    },
  },
  { timestamps: true },
);

messageSchema.index({ conversationId: 1, seq: 1 }, { unique: true });
// Finds what changed while someone was away.
messageSchema.index({ conversationId: 1, updatedAt: 1 });
// Finds the photos or files of a conversation.
messageSchema.index({ conversationId: 1, 'attachments.kind': 1, seq: -1 });
// Finds the replies to a message, and other messages with the same file.
messageSchema.index({ 'replyTo.messageId': 1 }, { sparse: true });
messageSchema.index({ 'attachments.publicId': 1 }, { sparse: true });
messageSchema.index({ senderId: 1, clientId: 1 }, { unique: true });

export const Message = mongoose.model('Message', messageSchema);
