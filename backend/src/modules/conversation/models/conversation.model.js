import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;

// A copy for the chat list, so it needs no lookup per row.
const lastMessageSchema = new mongoose.Schema(
  {
    seq: Number,
    senderId: ObjectId,
    type: { type: String, default: 'text' },
    text: String,
    system: { type: Object },
    // Only { kind, name } of each, to say "2 photos".
    attachments: { type: [Object], default: undefined },
    isDeleted: Boolean,
    createdAt: Date,
  },
  { _id: false },
);

const conversationSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['direct', 'group'], required: true },
    // Both user ids, sorted. Being unique, it allows one chat per pair of people.
    directKey: String,
    // The next three are for groups. A direct chat shows the other person instead.
    name: String,
    description: String,
    avatar: { publicId: String, url: String },
    // Groups count as accepted from the start.
    request: {
      status: { type: String, enum: ['pending', 'accepted', 'declined'], required: true },
      requestedBy: { type: ObjectId, ref: 'User', required: true },
    },
    // AI may only read messages after fromSeq, and only while it is on.
    ai: {
      isOn: Boolean,
      changedBy: { type: ObjectId, ref: 'User' },
      fromSeq: Number,
    },
    lastSeq: { type: Number, default: 0 },
    lastMessage: { type: lastMessageSchema, default: null },
    lastMessageAt: { type: Date, required: true },
  },
  { timestamps: true },
);

conversationSchema.index(
  { directKey: 1 },
  { unique: true, partialFilterExpression: { directKey: { $exists: true } } },
);

export const Conversation = mongoose.model('Conversation', conversationSchema);
