import mongoose from 'mongoose';

const usageSchema = new mongoose.Schema({
  day: { type: String, required: true },
  // A user id, or "app" for everyone together.
  who: { type: String, required: true },
  requests: { type: Number, default: 0 },
  inputTokens: { type: Number, default: 0 },
  outputTokens: { type: Number, default: 0 },
  expiresAt: { type: Date, required: true },
});

usageSchema.index({ day: 1, who: 1 }, { unique: true });
usageSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const Usage = mongoose.model('AiUsage', usageSchema);
