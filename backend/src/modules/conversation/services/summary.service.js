import { createHash } from 'node:crypto';
import { AppError } from '../../../utils/AppError.js';
import { findUsersByIds } from '../../user/services/user.service.js';
import { splitMessages } from './summary.prompt.js';
import { writeSummary } from './summary.writer.js';

const MAX_MESSAGES = 1_000;
const KEEP_MS = 60 * 60_000;
const MAX_KEPT = 200;

/** Sums up messages for one person. Nobody else in the chat sees it or hears about it. */
export function createSummaryService({ ai, aiAccess }) {
  // Finished summaries and those being written. Only in memory, because they hold private text.
  const kept = new Map();
  const stop = new AbortController();

  async function write(userId, reader, members, messages) {
    const points = await writeSummary({
      ...{ ai, userId, reader, members, messages },
      signal: stop.signal,
    });
    return points.map(({ text, sources }) => ({
      text,
      sources: sources.map((index) => {
        const { seq, senderId, createdAt } = messages[index];
        return { seq, senderId, createdAt };
      }),
    }));
  }

  function keep(key, points) {
    const now = Date.now();
    for (const [old, { until }] of kept) {
      if (until > now && kept.size < MAX_KEPT) break;
      kept.delete(old);
    }
    kept.set(key, { points, until: now + KEEP_MS });
    points.catch(() => kept.delete(key));
  }

  return {
    /** The messages after one number up to another. Both people and the AI switch are checked. */
    async summarize(userId, id, { after, upTo }) {
      const range = { after, upTo, count: MAX_MESSAGES };
      const messages = await aiAccess.read(userId, id, range);
      if (messages.length === 0) {
        throw new AppError(
          409,
          'NOTHING_TO_SUMMARISE',
          'There is nothing here that the AI may read. It cannot read photos, files or messages from before AI was turned on.',
        );
      }
      const [reader] = await findUsersByIds([userId]);
      const members = await aiAccess.listNames(id);
      const parts = splitMessages(messages, members);
      // The key holds everything the model gets to read. After an edit or a deletion it is
      // another one, so an outdated summary is never found.
      const key = createHash('sha256')
        .update(JSON.stringify([userId, id, reader.name, members, messages]))
        .digest('hex');
      const found = kept.get(key);
      if (!found || found.until < Date.now())
        keep(key, write(userId, reader.name, members, messages));
      const points = await kept.get(key).points;
      // It took a while. Someone may have been removed or turned AI off.
      await aiAccess.check(userId, id);
      const messageCount = parts.reduce((sum, { numbers }) => sum + numbers.size, 0);
      return {
        points,
        messageCount,
        // Older messages were left out.
        isShortened: messageCount < messages.length || messages.length === MAX_MESSAGES,
      };
    },

    /** Before the server stops. */
    async close() {
      stop.abort();
      await Promise.allSettled([...kept.values()].map(({ points }) => points));
    },
  };
}
