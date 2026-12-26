import { AppError } from '../utils/AppError.js';
import { createUserLimit } from './rateLimit.middleware.js';
import { verifyAccessToken } from '../utils/accessToken.js';

/** Far above what the app needs. Stops scripts, on every route without a limit of its own. */
const PER_MINUTE = 600;

/** Requires a valid access token and sets req.userId and req.sessionId. */
export function requireAuth({ env }) {
  function checkAuth(req, _res, next) {
    const [scheme, token] = (req.get('Authorization') ?? '').split(' ');
    const claims = scheme === 'Bearer' && verifyAccessToken(token, env.JWT_ACCESS_SECRET);
    if (!claims) return next(new AppError(401, 'UNAUTHENTICATED', 'Sign in to continue'));

    req.userId = claims.userId;
    req.sessionId = claims.sessionId;
    return next();
  }
  return [checkAuth, createUserLimit({ env, windowMs: 60_000, limit: PER_MINUTE })];
}
