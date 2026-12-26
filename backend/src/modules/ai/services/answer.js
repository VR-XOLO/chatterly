import { randomUUID } from 'node:crypto';
import { AppError } from '../../../utils/AppError.js';

/** An answer that is being written. Set isStopped before aborting when a person ended it. */
export const createReply = (fields) => ({
  id: randomUUID(),
  text: '',
  stop: new AbortController(),
  isStopped: false,
  ...fields,
});

/**
 * Fills reply.text piece by piece. onChunk gets { replyId, at, text }, where "at" lets a browser
 * notice when it missed a piece. Never fails, but returns { status, error }.
 */
export async function writeAnswer({ ai, logger, reply, buildRequest, onChunk }) {
  const { signal } = reply.stop;
  let isCut = false;
  let error = null;
  try {
    const request = await buildRequest();
    // Stopped before it began, so it should not count as a request.
    if (!signal.aborted) {
      for await (const part of ai.stream({ ...request, signal })) {
        if (signal.aborted) break;
        if (part.text) {
          onChunk({ replyId: reply.id, at: reply.text.length, text: part.text });
          reply.text += part.text;
        } else isCut = part.isCut;
      }
    }
    if (!signal.aborted && reply.text.trim() === '') {
      error = { code: 'AI_NO_ANSWER', message: 'The AI gave no answer. Try again.' };
    }
  } catch (err) {
    if (!(err instanceof AppError)) logger.error({ err }, 'An answer failed');
    error =
      err instanceof AppError
        ? { code: err.code, message: err.message }
        : { code: 'ANSWER_FAILED', message: 'The answer failed. Try again.' };
  }
  if (reply.isStopped) return { status: 'stopped', error: null };
  if (error || signal.aborted) return { status: 'failed', error };
  return { status: isCut ? 'cut' : 'complete', error };
}

export const NOT_SAVED = { code: 'ANSWER_NOT_SAVED', message: 'The answer could not be saved.' };
/** complete, cut (longest length reached), stopped (by a person) or failed (broke off). */
export const ANSWER_STATUSES = ['complete', 'cut', 'stopped', 'failed'];
