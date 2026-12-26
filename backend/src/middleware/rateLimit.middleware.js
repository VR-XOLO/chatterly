import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { AppError } from '../utils/AppError.js';

export const byAddress = (req) => ipKeyGenerator(req.ip);

/** For routes behind requireAuth. Changing networks does not start a new count. */
export const createUserLimit = (options) =>
  createRateLimit({ ...options, keyBy: (req) => req.userId });

/** Counts in memory, which is enough for the single server we run. */
export function createRateLimit({ env, windowMs, limit, keyBy = byAddress, ...options }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: () => env.RATE_LIMITS === 'off',
    keyGenerator: keyBy,
    handler: (_req, _res, next) =>
      next(
        new AppError(429, 'TOO_MANY_REQUESTS', 'Too many attempts. Wait a while, then try again.'),
      ),
    ...options,
  });
}
