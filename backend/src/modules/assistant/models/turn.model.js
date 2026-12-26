import mongoose from 'mongoose';
import { ANSWER_STATUSES } from '../../ai/services/answer.js';

const answerSchema = new mongoose.Schema(
  {
    text: { type: String, required: true },
    status: { type: String, enum: ANSWER_STATUSES, required: true },
  },
  { _id: false },
);

/** One question and its answer. Without an answer, something went wrong and it can be asked again. */
const turnSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.ObjectId, required: true },
    seq: { type: Number, required: true },
    clientId: { type: String, required: true },
    question: { type: String, required: true },
    answer: { type: answerSchema, default: null },
  },
  { timestamps: true },
);
turnSchema.index({ userId: 1, seq: 1 }, { unique: true });
turnSchema.index({ userId: 1, clientId: 1 }, { unique: true });

export const Turn = mongoose.model('AssistantTurn', turnSchema);
