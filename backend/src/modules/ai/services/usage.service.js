import { AppError } from '../../../utils/AppError.js';
import { Usage } from '../models/usage.model.js';

const DUPLICATE_KEY = 11000;
const KEEP_MS = 90 * 24 * 60 * 60_000;
const EVERYONE = 'app';

// Google's own daily limits start again at midnight Pacific time, so ours do too.
const pacificDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' });

/** Counts AI requests per day. In the database, because Render's free server restarts often. */
export function createUsageService({ env }) {
  const today = () => pacificDay.format(new Date());

  /** Counts one request, unless that is over the limit. Safe when several arrive at once. */
  async function take(day, who, limit) {
    const belowLimit = { day, who, requests: { $lt: limit } };
    const add = { $inc: { requests: 1 } };
    try {
      const expiresAt = new Date(Date.now() + KEEP_MS);
      await Usage.updateOne(belowLimit, { ...add, $setOnInsert: { expiresAt } }, { upsert: true });
      return true;
    } catch (err) {
      if (err.code !== DUPLICATE_KEY) throw err;
      // The counter exists: it is full, or another request created it at the same moment.
      return (await Usage.updateOne(belowLimit, add)).matchedCount === 1;
    }
  }

  const add = (day, who, fields) => Usage.updateOne({ day, who }, { $inc: fields });

  return {
    /** Returns { day, who }: where it was counted, for record and giveBack. */
    async reserve(userId, { isOwnWork = false } = {}) {
      const day = today();
      if (!isOwnWork && !(await take(day, userId, env.AI_DAILY_LIMIT_PER_PERSON))) {
        throw new AppError(
          429,
          'AI_LIMIT_REACHED',
          `You have used AI ${env.AI_DAILY_LIMIT_PER_PERSON} times today. Try again tomorrow.`,
        );
      }
      if (!(await take(day, EVERYONE, env.AI_DAILY_LIMIT))) {
        if (!isOwnWork) await add(day, userId, { requests: -1 });
        throw new AppError(
          429,
          'AI_APP_LIMIT_REACHED',
          'Chatterly has used up its AI for today. Try again tomorrow.',
        );
      }
      return { day, who: isOwnWork ? [EVERYONE] : [userId, EVERYONE] };
    },

    giveBack: ({ day, who }) => Promise.all(who.map((each) => add(day, each, { requests: -1 }))),

    record: (day, userId, { input, output }) =>
      Promise.all(
        [userId, EVERYONE].map((who) =>
          add(day, who, { inputTokens: input, outputTokens: output }),
        ),
      ),

    async leftToday(userId) {
      const counts = await Usage.find({ day: today(), who: { $in: [userId, EVERYONE] } }).lean();
      const used = (who) => counts.find((count) => count.who === who)?.requests ?? 0;
      return Math.max(
        0,
        Math.min(env.AI_DAILY_LIMIT_PER_PERSON - used(userId), env.AI_DAILY_LIMIT - used(EVERYONE)),
      );
    },
  };
}
