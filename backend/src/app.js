import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { aiRoutes } from './modules/ai/routes/ai.routes.js';
import { createAiService } from './modules/ai/services/ai.service.js';
import { assistantRoutes } from './modules/assistant/routes/assistant.routes.js';
import { createAssistantService } from './modules/assistant/services/assistant.service.js';
import { errorHandler, notFound } from './middleware/error.middleware.js';
import { createUploadService } from './modules/upload/services/upload.service.js';
import { uploadRoutes } from './modules/upload/routes/upload.routes.js';
import { listenToSocket } from './modules/conversation/conversation.events.js';
import { conversationRoutes } from './modules/conversation/routes/conversation.routes.js';
import { actionRoutes } from './modules/conversation/routes/action.routes.js';
import { createActionService } from './modules/conversation/services/action.service.js';
import { createAiReplyService } from './modules/conversation/services/aiReply.service.js';
import { createSummaryService } from './modules/conversation/services/summary.service.js';
import { createAiAccessService } from './modules/conversation/services/aiAccess.service.js';
import { createChanger } from './modules/conversation/services/conversation.change.js';
import { createAnnouncer } from './modules/conversation/services/conversation.announcer.js';
import { createConversationService } from './modules/conversation/services/conversation.service.js';
import { listConversationIds } from './modules/conversation/services/conversation.store.js';
import { createConversationViews } from './modules/conversation/services/conversation.view.js';
import { createGroupService } from './modules/conversation/services/group.service.js';
import { isSessionActive } from './modules/auth/services/session.service.js';
import { authRoutes } from './modules/auth/routes/auth.routes.js';
import { userRoutes } from './modules/user/routes/user.routes.js';
import { gifRoutes } from './modules/gif/routes/gif.routes.js';
import { healthRoutes } from './modules/health/routes/health.routes.js';

/** Builds the app without opening a port or a database connection, so tests can use it directly. */
export function createApp({ env, logger, storage, model, realtime }) {
  const app = express();
  const uploads = createUploadService({ storage, logger });
  const views = createConversationViews({ realtime });
  const announcer = createAnnouncer({ realtime, views });
  const conversations = createConversationService({
    ...{ realtime, announcer, views, uploads },
    onMessage: (stored) => aiReplies.consider(stored),
  });
  const { writeOnce } = conversations;
  const actions = createActionService({ announcer, uploads, writeOnce });
  const change = createChanger({
    announcer,
    onChange: (result) => aiReplies.chatChanged(result),
  });
  const groups = createGroupService({ announcer, change, views });
  const ai = createAiService({ model, env, logger });
  const assistant = createAssistantService({ ai, realtime, logger });
  const aiAccess = createAiAccessService({ change, views, isAiAvailable: Boolean(model) });
  const aiReplies = createAiReplyService({ ai, aiAccess, announcer, realtime, logger });
  const summaries = createSummaryService({ ai, aiAccess });
  realtime.setHooks({
    isSessionActive,
    loadConversationIds: listConversationIds,
    onSocket: (socket) => listenToSocket(socket, { conversations, logger }),
    onPresence: conversations.presenceChanged,
  });
  // Run by start.js.
  app.locals.removeAbandonedUploads = uploads.removeAbandoned;
  app.locals.stopAnswers = () =>
    Promise.all([assistant.close(), aiReplies.close(), summaries.close()]);
  app.set('trust proxy', env.TRUST_PROXY_HOPS);

  app.use(
    pinoHttp({
      logger,
      autoLogging: { ignore: (req) => req.url === '/api/health' },
      // A search holds an email address, which has no place in the logs.
      serializers: { req: ({ query: _query, ...req }) => ({ ...req, url: req.url.split('?')[0] }) },
    }),
  );
  app.use(helmet());
  app.use(cors({ origin: env.CLIENT_ORIGIN, credentials: true }));
  app.use(express.json({ limit: '100kb' }));
  // Answers hold private messages, and computers are shared.
  app.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  app.use('/api/health', healthRoutes({ env }));
  app.use('/api/auth', authRoutes({ env, realtime }));
  app.use('/api/users', userRoutes({ env, uploads, realtime }));
  app.use(
    '/api/conversations',
    conversationRoutes({ env, aiAccess, aiReplies, conversations, groups, summaries, uploads }),
  );
  app.use('/api/messages', actionRoutes({ env, actions, conversations }));
  app.use('/api/ai', aiRoutes({ env, ai }));
  app.use('/api/assistant', assistantRoutes({ env, assistant }));
  app.use('/api/gifs', gifRoutes({ env }));
  app.use('/api/uploads', uploadRoutes({ env, uploads }));

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
