import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { inject } from 'vitest';
import { createApp } from '../src/app.js';
import { parseEnv } from '../src/config/env.js';
import { createRealtime } from '../src/sockets/realtime.js';
import { createLogger } from '../src/utils/logger.js';

export const testEnv = parseEnv({
  NODE_ENV: 'test',
  LOG_LEVEL: 'silent',
  MONGODB_URI: 'mongodb://unused',
  JWT_ACCESS_SECRET: 'test-secret-that-is-long-enough-123',
  CLIENT_ORIGIN: 'http://localhost:5180',
});

export const createTestRealtime = (options) =>
  createRealtime({ env: testEnv, logger: createLogger(testEnv), ...options });

export const createTestApp = (env = {}, storage = null, realtime = createTestRealtime()) =>
  createApp({
    realtime,
    env: { ...testEnv, ...env },
    logger: createLogger(testEnv),
    storage,
  });

/** Every test file gets its own database, so files can run at the same time. */
export async function connectTestDatabase() {
  await mongoose.connect(inject('mongoUri'), { dbName: `test-${randomUUID()}` });
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
}

export async function dropTestDatabase() {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}
