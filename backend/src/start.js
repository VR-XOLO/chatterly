import { createServer } from 'node:http';
import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { EnvError, loadEnv } from './config/env.js';
import { createRealtime } from './sockets/realtime.js';
import { createLogger } from './utils/logger.js';

const SHUTDOWN_LIMIT_MS = 10_000;
const CLEANUP_EVERY_MS = 60 * 60_000;

function readEnvOrExit() {
  try {
    return loadEnv();
  } catch (err) {
    if (!(err instanceof EnvError)) throw err;
    console.error(err.message);
    process.exit(1);
  }
}

/** Starts everything. createStorage(env) and createModel(env) are parameters, so the E2E tests need no outside service. */
export async function start({ createStorage, createModel }) {
  const env = readEnvOrExit();
  const logger = createLogger(env);
  const realtime = createRealtime({ env, logger });
  const app = createApp({
    env,
    logger,
    realtime,
    storage: createStorage(env),
    model: createModel(env),
  });
  const server = createServer(app);
  realtime.attach(server);

  try {
    await connectDatabase(env.MONGODB_URI, logger);
  } catch (err) {
    logger.fatal(
      { err },
      'Could not connect to MongoDB. Check MONGODB_URI, and that Atlas allows this IP address under Network Access.',
    );
    process.exit(1);
  }

  server.on('error', (err) => {
    logger.fatal({ err }, 'The server could not start');
    process.exit(1);
  });
  server.listen(env.PORT, () => logger.info(`API ready on port ${server.address().port}`));

  // Render's free service sleeps, so this also runs at every start.
  async function cleanUp() {
    try {
      const count = await app.locals.removeAbandonedUploads();
      if (count > 0) logger.info({ count }, 'Removed uploads that were never sent');
    } catch (err) {
      logger.error({ err }, 'Could not remove old uploads');
    }
  }
  cleanUp();
  setInterval(cleanUp, CLEANUP_EVERY_MS).unref();

  // Render sends SIGTERM on every deploy. Let open requests finish before leaving.
  let stopping = false;
  async function shutDown(signal) {
    if (stopping) return;
    stopping = true;
    logger.info({ signal }, 'Shutting down');

    setTimeout(() => {
      logger.error('Shutdown took too long, leaving now');
      process.exit(1);
    }, SHUTDOWN_LIMIT_MS).unref();

    await app.locals.stopAnswers();
    // Also closes the HTTP server. Browsers reconnect to the new one by themselves.
    await realtime.close();
    await disconnectDatabase();
    process.exit(0);
  }

  process.on('SIGTERM', shutDown);
  process.on('SIGINT', shutDown);
}
