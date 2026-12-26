import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { inject } from 'vitest';
import { createApp } from '../src/app.js';
import { parseEnv } from '../src/config/env.js';
import { createLogger } from '../src/utils/logger.js';

export const testEnv = parseEnv({
  NODE_ENV: 'test',
  LOG_LEVEL: 'silent',
  MONGODB_URI: 'mongodb://unused',
  CLIENT_ORIGIN: 'http://localhost:5180',
});

export const createTestApp = (env = {}) =>
  createApp({ env: { ...testEnv, ...env }, logger: createLogger(testEnv) });

/** Every test file gets its own database, so files can run at the same time. */
export async function connectTestDatabase() {
  await mongoose.connect(inject('mongoUri'), { dbName: `test-${randomUUID()}` });
}

export async function dropTestDatabase() {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}
