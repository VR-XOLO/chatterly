import { createServer } from 'node:http';
import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { EnvError, loadEnv } from './config/env.js';
import { createLogger } from './utils/logger.js';

const SHUTDOWN_LIMIT_MS = 10_000;

function readEnvOrExit() {
  try {
    return loadEnv();
  } catch (err) {
    if (!(err instanceof EnvError)) throw err;
    console.error(err.message);
    process.exit(1);
  }
}

const env = readEnvOrExit();
const logger = createLogger(env);
const server = createServer(createApp({ env, logger }));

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

  await new Promise((resolve) => server.close(resolve));
  await disconnectDatabase();
  process.exit(0);
}

process.on('SIGTERM', shutDown);
process.on('SIGINT', shutDown);
