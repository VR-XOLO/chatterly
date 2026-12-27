import { Router } from 'express';
import { requireAuth } from '../../../middleware/auth.middleware.js';
import { createGifController } from '../controllers/gif.controller.js';

/**
 * KLIPY's terms ask that browsers search directly, not through a server like this one. So the
 * key is not a secret, but only people with an account get it. Null switches GIFs off.
 */
export function gifRoutes({ env }) {
  const router = Router();
  const controller = createGifController({ env });
  router.use(requireAuth({ env }));
  router.get('/key', controller.getKey);
  return router;
}
