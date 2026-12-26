import { setTimeout as wait } from 'node:timers/promises';
import { AppError } from '../../../utils/AppError.js';
import { createUsageService } from './usage.service.js';

const MAX_TRIES = 3;
const RETRY_MS = 500;
/** How long the model may stay silent, before its first word and between words. */
const SILENCE_MS = 20_000;
/** Bounds what one request can cost. About 15,000 tokens of English. */
const MAX_INPUT_CHARS = 60_000;
const MAX_OUTPUT_TOKENS = 1024;

const failures = {
  busy: ['AI_BUSY', 'The AI is not answering right now. Try again in a minute.'],
  quota: ['AI_QUOTA_REACHED', 'The AI has reached its limit for today. Try again tomorrow.'],
  setup: ['AI_UNAVAILABLE', 'AI is not available right now.'],
};
const toAppError = (kind) =>
  kind === 'blocked'
    ? new AppError(422, 'AI_BLOCKED', 'The AI did not answer because of its content rules.')
    : new AppError(503, ...failures[kind]);

/** Everything that uses AI goes through stream(), so limits and logs cannot be forgotten. */
export function createAiService({
  model,
  env,
  logger,
  retryMs = RETRY_MS,
  silenceMs = SILENCE_MS,
}) {
  const usage = createUsageService({ env });

  /**
   * One try. Ends when the caller stops it, or when the model stays silent for too long. It does
   * not wait for the model to react, because Google's SDK can ignore the signal for a while.
   */
  async function* tryOnce(request, signal) {
    const stop = new AbortController();
    const stopped = new Promise((_resolve, reject) => {
      stop.signal.addEventListener('abort', () => reject(stop.signal.reason), { once: true });
    });
    stopped.catch(() => {});
    const onCallerStop = () => stop.abort(new Error('Stopped by the caller'));
    signal?.addEventListener('abort', onCallerStop, { once: true });
    if (signal?.aborted) onCallerStop();

    const parts = model.stream({ ...request, signal: stop.signal });
    try {
      for (;;) {
        const silence = setTimeout(() => {
          stop.abort(Object.assign(new Error('Silent for too long'), { isSilence: true }));
        }, silenceMs);
        const { done, value } = await Promise.race([parts.next(), stopped]).finally(() =>
          clearTimeout(silence),
        );
        if (done) return;
        yield value;
      }
    } finally {
      signal?.removeEventListener('abort', onCallerStop);
      // Ends the request to Google, also when the caller left the loop.
      stop.abort();
      parts.return().catch(() => {});
    }
  }

  return {
    isAvailable: Boolean(model),

    /** What the app needs to know before it offers AI. */
    async getInfo(userId) {
      return {
        isAvailable: Boolean(model),
        // On the free tier, Google uses what is sent, and people there may read it.
        isPaidTier: env.GEMINI_TIER === 'paid',
        leftToday: model ? await usage.leftToday(userId) : 0,
      };
    },

    /**
     * Yields { text } pieces, then { isCut } at the end. purpose is only for the log. isOwnWork is
     * for what nobody asked for: it counts for the app, but not as a request of the person. Stop
     * by aborting the signal, or by leaving the loop. Failures come as AppErrors.
     */
    async *stream({
      userId,
      purpose,
      isOwnWork = false,
      system,
      messages,
      maxOutputTokens,
      responseSchema,
      signal,
    }) {
      if (!model) throw toAppError('setup');
      const inputChars = messages.reduce((sum, { text }) => sum + text.length, system.length);
      if (inputChars > MAX_INPUT_CHARS) {
        throw new AppError(400, 'AI_INPUT_TOO_LONG', 'This is too much text for the AI at once.');
      }

      const counted = await usage.reserve(userId, { isOwnWork });
      const request = {
        ...{ system, messages, maxOutputTokens: maxOutputTokens ?? MAX_OUTPUT_TOKENS },
        ...(responseSchema && { responseSchema }),
      };
      const startedAt = Date.now();
      let outputChars = 0;
      let tokens = null;
      let tries = 0;
      // Stays like this when the caller leaves the loop early.
      let outcome = 'stopped';
      try {
        while (!tokens) {
          tries += 1;
          try {
            for await (const part of tryOnce(request, signal)) {
              if (part.usage) {
                tokens = part.usage;
                outcome = part.isCut ? 'cut' : 'complete';
                yield { isCut: part.isCut };
              } else {
                outputChars += part.text.length;
                yield { text: part.text };
              }
            }
            // The connection ended without saying that the answer is complete.
            if (!tokens) throw Object.assign(new Error('Ended early'), { kind: 'busy' });
          } catch (err) {
            if (signal?.aborted) return;
            const kind = err.isSilence ? 'busy' : err.kind;
            // Once words are out, starting over would show them twice.
            const canRetry = kind === 'busy' && !err.isSilence && outputChars === 0;
            if (canRetry && tries < MAX_TRIES) {
              await wait(retryMs * 2 ** (tries - 1) * (1 + Math.random()), null, { signal }).catch(
                () => {},
              );
              if (signal?.aborted) return;
              continue;
            }
            outcome = err.isSilence ? 'silent' : (kind ?? 'error');
            // Never the text. The code of the model's error is enough to find the cause.
            logger[kind === 'busy' || kind === 'blocked' ? 'warn' : 'error'](
              kind ? { purpose, kind, code: err.code } : { purpose, err },
              'An AI request failed',
            );
            throw kind ? toAppError(kind) : err;
          }
        }
      } finally {
        const isAnswered = outputChars > 0 || tokens;
        // Nobody should lose one of their requests to a failure of ours or of Google.
        if (!isAnswered && !['stopped', 'blocked'].includes(outcome)) {
          await usage.giveBack(counted);
        }
        // An answer that was stopped comes without numbers. Four characters are about one token.
        const spent = tokens ?? {
          input: isAnswered ? Math.ceil(inputChars / 4) : 0,
          output: Math.ceil(outputChars / 4),
        };
        await usage.record(counted.day, userId, spent);
        logger.info(
          {
            ...{ purpose, userId, outcome, tries, ms: Date.now() - startedAt },
            ...{ inputTokens: spent.input, outputTokens: spent.output, isEstimate: !tokens },
          },
          'AI request',
        );
      }
    },
  };
}
