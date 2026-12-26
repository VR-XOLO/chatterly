import { Router } from 'express';
import { requireAuth } from '../../../middleware/auth.middleware.js';
import { createUserLimit } from '../../../middleware/rateLimit.middleware.js';
import { validate } from '../../../middleware/validate.middleware.js';
import { createConversationController } from '../controllers/conversation.controller.js';
import { createGroupController } from '../controllers/group.controller.js';
import {
  aiBody,
  aiStopBody,
  directBody,
  groupBody,
  groupChanges,
  idParams,
  listQuery,
  memberParams,
  membersBody,
  personParams,
  photoBody,
  readBody,
  roleBody,
  summaryBody,
} from '../conversation.validation.js';
import { messageBody, messagesQuery, sharedQuery } from '../../message/message.validation.js';

export function conversationRoutes({
  env,
  aiAccess,
  aiReplies,
  conversations,
  groups,
  summaries,
  uploads,
}) {
  const router = Router();
  const controller = createConversationController({
    ...{ aiAccess, aiReplies, conversations, summaries },
  });
  const group = createGroupController({ groups, uploads });
  const withId = validate({ params: idParams });

  // Each check of a file uses up some of the 500 questions an hour that Cloudinary answers.
  const fileLimit = createUserLimit({
    env,
    windowMs: 60 * 60_000,
    limit: 100,
    skip: (req) => env.RATE_LIMITS === 'off' || !(req.body?.attachments?.length > 0),
  });
  const photoLimit = createUserLimit({ env, windowMs: 60 * 60_000, limit: 30 });

  router.use(requireAuth({ env }));
  router.get('/', validate({ query: listQuery }), controller.list);
  router.get('/direct/:userId', validate({ params: personParams }), controller.findDirect);
  router.post(
    '/direct',
    // Slows down anyone writing to many strangers.
    createUserLimit({ env, windowMs: 60 * 60_000, limit: 30 }),
    validate({ body: directBody }),
    controller.startDirect,
  );
  router.get('/contacts', group.listContacts);
  router.post(
    '/group',
    createUserLimit({ env, windowMs: 60 * 60_000, limit: 30 }),
    validate({ body: groupBody }),
    group.create,
  );
  router.get('/:id', withId, controller.get);
  router.get(
    '/:id/messages',
    validate({ params: idParams, query: messagesQuery }),
    controller.listMessages,
  );
  router.get(
    '/:id/shared',
    validate({ params: idParams, query: sharedQuery }),
    controller.listShared,
  );
  router.post(
    '/:id/messages',
    createUserLimit({ env, windowMs: 60_000, limit: 120 }),
    fileLimit,
    validate({ params: idParams, body: messageBody }),
    controller.sendMessage,
  );
  router.post('/:id/read', validate({ params: idParams, body: readBody }), controller.markRead);
  router.post('/:id/accept', withId, controller.accept);
  router.post('/:id/decline', withId, controller.decline);

  // Each of these writes a message into the chat, so they are limited like messages.
  const changeLimit = createUserLimit({
    env,
    windowMs: 60_000,
    limit: 60,
  });
  const change = (schemas) => [changeLimit, validate({ params: idParams, ...schemas })];
  const withMember = { params: memberParams };
  router.patch('/:id', change({ body: groupChanges }), group.update);
  router.put('/:id/avatar', photoLimit, change({ body: photoBody }), group.saveAvatar);
  router.delete('/:id/avatar', change(), group.removeAvatar);
  router.put('/:id/ai', change({ body: aiBody }), controller.setAiSwitch);
  router.post('/:id/ai/stop', validate({ params: idParams, body: aiStopBody }), controller.stopAi);
  router.post(
    '/:id/summary',
    createUserLimit({ env, windowMs: 60_000, limit: 20 }),
    validate({ params: idParams, body: summaryBody }),
    controller.summarize,
  );
  router.get('/:id/members', withId, group.listMembers);
  router.post('/:id/members', change({ body: membersBody }), group.addMembers);
  router.patch('/:id/members/:userId', change({ ...withMember, body: roleBody }), group.setRole);
  router.delete('/:id/members/:userId', change(withMember), group.removeMember);
  router.post('/:id/leave', change(), group.leave);
  return router;
}
