import { Router } from 'express';
import { requireAuth } from '../../../middleware/auth.middleware.js';
import { createAiController } from '../controllers/ai.controller.js';

export function aiRoutes({ env, ai }) {
  const router = Router();
  const controller = createAiController({ ai });
  router.use(requireAuth({ env }));
  router.get('/', controller.getInfo);
  return router;
}
