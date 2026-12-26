import { Router } from 'express';
import { requireAuth } from '../../../middleware/auth.middleware.js';
import { byAddress, byCaller, createRateLimit } from '../../../middleware/rateLimit.middleware.js';
import { validate } from '../../../middleware/validate.middleware.js';
import { loginBody, registerBody, usernameQuery } from '../auth.validation.js';
import { createAuthController } from '../controllers/auth.controller.js';

const MINUTE = 60_000;

export function authRoutes({ env, realtime }) {
  const router = Router();
  const controller = createAuthController({ env, realtime });
  const limit = (options) => createRateLimit({ env, ...options });

  // Only failures count. The first limit protects one account, the second stops one address
  // from trying a common password on many accounts.
  const loginLimits = [
    limit({
      windowMs: 15 * MINUTE,
      limit: 10,
      keyBy: (req) => `${byAddress(req)}|${req.valid.body.email}`,
      skipSuccessfulRequests: true,
    }),
    limit({ windowMs: 15 * MINUTE, limit: 50, skipSuccessfulRequests: true }),
    // Checking a password is slow on purpose, so right ones count here too.
    limit({ windowMs: 15 * MINUTE, limit: 200 }),
    // Holds when someone makes up a new address for every try.
    limit({ windowMs: 15 * MINUTE, limit: 500, keyBy: byCaller, skipSuccessfulRequests: true }),
  ];

  router.post(
    '/register',
    validate({ body: registerBody }),
    limit({ windowMs: 60 * MINUTE, limit: 20 }),
    limit({ windowMs: 60 * MINUTE, limit: 200, keyBy: byCaller }),
    controller.register,
  );
  router.post('/login', validate({ body: loginBody }), loginLimits, controller.login);
  router.post('/refresh', controller.refresh);
  router.post('/logout', controller.logout);
  router.post('/logout-all', requireAuth({ env }), controller.logoutAll);
  router.get(
    '/username-available',
    limit({ windowMs: MINUTE, limit: 60 }),
    validate({ query: usernameQuery }),
    controller.usernameAvailable,
  );

  return router;
}
