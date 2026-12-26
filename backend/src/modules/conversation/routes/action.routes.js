import { Router } from 'express';
import { requireAuth } from '../../../middleware/auth.middleware.js';
import { createUserLimit } from '../../../middleware/rateLimit.middleware.js';
import { validate } from '../../../middleware/validate.middleware.js';
import {
  deleteQuery,
  editBody,
  forwardBody,
  reactionBody,
} from '../../message/message.validation.js';
import { createActionController } from '../controllers/action.controller.js';
import { idParams } from '../conversation.validation.js';

/** Under /api/messages. Part of conversations, because membership decides who may do what. */
export function actionRoutes({ env, actions, conversations }) {
  const router = Router();
  const controller = createActionController({ actions, conversations });
  const limit = (perMinute) => createUserLimit({ env, windowMs: 60_000, limit: perMinute });
  const changes = limit(120);
  const check = (schemas) => validate({ params: idParams, ...schemas });

  router.use(requireAuth({ env }));
  router.get('/:id/receipts', check(), controller.listReceipts);
  router.patch('/:id', changes, check({ body: editBody }), controller.edit);
  router.delete('/:id', changes, check({ query: deleteQuery }), controller.remove);
  router.put('/:id/reaction', changes, check({ body: reactionBody }), controller.react);
  router.delete('/:id/reaction', changes, check(), controller.removeReaction);
  router.post('/:id/forward', limit(30), check({ body: forwardBody }), controller.forward);
  return router;
}
