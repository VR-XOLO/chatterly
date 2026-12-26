import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { errorHandler, notFound } from './middleware/error.middleware.js';
import { healthRoutes } from './modules/health/routes/health.routes.js';

/** Builds the app without opening a port or a database connection, so tests can use it directly. */
export function createApp({ env, logger }) {
  const app = express();

  app.use(
    pinoHttp({
      logger,
      autoLogging: { ignore: (req) => req.url === '/api/health' },
    }),
  );
  app.use(helmet());
  app.use(cors({ origin: env.CLIENT_ORIGIN, credentials: true }));
  app.use(express.json({ limit: '100kb' }));

  app.use('/api/health', healthRoutes({ env }));

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
