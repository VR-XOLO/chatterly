import mongoose from 'mongoose';

/** One refresh token. Tokens that replace each other share a familyId, one family per sign-in. */
const sessionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    familyId: { type: String, required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    userAgent: String,
    rotatedAt: { type: Date, default: null },
    revokedAt: { type: Date, default: null },
    // MongoDB deletes the record once this date has passed.
    expiresAt: { type: Date, required: true, expires: 0 },
  },
  { timestamps: true },
);

export const Session = mongoose.model('Session', sessionSchema);
