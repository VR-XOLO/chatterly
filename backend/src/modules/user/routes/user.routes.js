import { Router } from 'express';
import { requireAuth } from '../../../middleware/auth.middleware.js';
import { createUserLimit } from '../../../middleware/rateLimit.middleware.js';
import { validate } from '../../../middleware/validate.middleware.js';
import { createUserController } from '../controllers/user.controller.js';
import { avatarBody, passwordBody, profileBody, searchQuery } from '../user.validation.js';

export function userRoutes({ env, uploads, realtime }) {
  const router = Router();
  const controller = createUserController({ uploads, realtime });

  // Each check of a photo uses up some of the 500 questions an hour that Cloudinary answers.
  const photoLimit = createUserLimit({ env, windowMs: 60 * 60_000, limit: 30 });

  router.use(requireAuth({ env }));
  router.get('/me', controller.getMe);
  router.get(
    '/search',
    createUserLimit({ env, windowMs: 60_000, limit: 60 }),
    validate({ query: searchQuery }),
    controller.search,
  );
  router.patch('/me', validate({ body: profileBody }), controller.updateMe);
  router.put('/me/avatar', photoLimit, validate({ body: avatarBody }), controller.saveAvatar);
  router.delete('/me/avatar', controller.removeAvatar);
  router.post(
    '/me/password',
    validate({ body: passwordBody }),
    // Someone at an unlocked computer must not be able to guess the password here.
    createUserLimit({
      env,
      windowMs: 15 * 60_000,
      limit: 10,
      skipSuccessfulRequests: true,
    }),
    controller.changePassword,
  );
  return router;
}
