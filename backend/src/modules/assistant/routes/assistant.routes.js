import { Router } from 'express';
import { requireAuth } from '../../../middleware/auth.middleware.js';
import { createUserLimit } from '../../../middleware/rateLimit.middleware.js';
import { validate } from '../../../middleware/validate.middleware.js';
import { askBody, listQuery, regenerateBody, stopBody } from '../assistant.validation.js';
import { createAssistantController } from '../controllers/assistant.controller.js';

export function assistantRoutes({ env, assistant }) {
  const router = Router();
  const controller = createAssistantController({ assistant });
  const questions = createUserLimit({ env, windowMs: 60_000, limit: 20 });

  router.use(requireAuth({ env }));
  router.get('/', validate({ query: listQuery }), controller.list);
  router.post('/questions', questions, validate({ body: askBody }), controller.ask);
  router.post('/regenerate', questions, validate({ body: regenerateBody }), controller.regenerate);
  router.post('/stop', validate({ body: stopBody }), controller.stop);
  router.delete('/', controller.clear);
  return router;
}
