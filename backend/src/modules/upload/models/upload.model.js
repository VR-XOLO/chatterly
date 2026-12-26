import mongoose from 'mongoose';

/**
 * A file that was signed for but is not used anywhere yet. Using it deletes the record, so
 * whatever is still here after a day was abandoned.
 */
const uploadSchema = new mongoose.Schema(
  {
    publicId: { type: String, required: true, unique: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    kind: { type: String, required: true },
    status: { type: String, enum: ['pending', 'removing'], default: 'pending' },
  },
  { timestamps: true },
);

uploadSchema.index({ createdAt: 1 });

export const Upload = mongoose.model('Upload', uploadSchema);
