import { Router } from 'express';
import { requireAuth } from '../../../middleware/auth.middleware.js';
import { createUserLimit } from '../../../middleware/rateLimit.middleware.js';
import { validate } from '../../../middleware/validate.middleware.js';
import { createUploadController } from '../controllers/upload.controller.js';
import { signatureBody } from '../upload.validation.js';

export function uploadRoutes({ env, uploads }) {
  const router = Router();
  const controller = createUploadController({ uploads });
  router.post(
    '/signature',
    requireAuth({ env }),
    createUserLimit({ env, windowMs: 60 * 60_000, limit: 300 }),
    validate({ body: signatureBody }),
    controller.createSignature,
  );
  return router;
}
