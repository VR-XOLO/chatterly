import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;

const memberSchema = new mongoose.Schema(
  {
    conversationId: { type: ObjectId, ref: 'Conversation', required: true },
    userId: { type: ObjectId, ref: 'User', required: true, index: true },
    role: { type: String, enum: ['admin', 'member'], default: 'member' },
    // The first message this person may see.
    joinedSeq: { type: Number, default: 1 },
    joinedAt: { type: Date, default: Date.now },
    // Set instead of deleting, so old messages keep the name of who wrote them.
    leftAt: { type: Date, default: null },
    // Everything up to this seq has been read. One number instead of a mark on every message.
    lastReadSeq: { type: Number, default: 0 },
    // The newest message this person deleted for themselves, for the chat list.
    hiddenSeq: Number,
    lastDeliveredSeq: { type: Number, default: 0 },
  },
  { timestamps: true },
);

memberSchema.index({ conversationId: 1, userId: 1 }, { unique: true });

export const Member = mongoose.model('Member', memberSchema);
