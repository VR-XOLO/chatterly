import mongoose from 'mongoose';

/** What belongs to someone's whole chat with the assistant. The summary covers up to summarizedSeq. */
const assistantChatSchema = new mongoose.Schema({
  userId: { type: mongoose.ObjectId, required: true, unique: true },
  lastSeq: { type: Number, default: 0 },
  summary: { type: String, default: '' },
  summarizedSeq: { type: Number, default: 0 },
});

export const AssistantChat = mongoose.model('AssistantChat', assistantChatSchema);
