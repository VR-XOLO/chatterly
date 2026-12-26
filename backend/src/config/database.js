import mongoose from 'mongoose';

const STATES = ['down', 'up', 'connecting', 'disconnecting'];

export async function connectDatabase(uri, logger) {
  mongoose.connection.on('disconnected', () => logger.warn('MongoDB disconnected'));
  mongoose.connection.on('reconnected', () => logger.info('MongoDB reconnected'));
  mongoose.connection.on('error', (err) => logger.error({ err }, 'MongoDB error'));

  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000 });
  // Unique indexes guard usernames and emails, so they must exist before the first request.
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
  logger.info({ database: mongoose.connection.name }, 'MongoDB connected');
}

export async function disconnectDatabase() {
  await mongoose.disconnect();
}

export function databaseStatus() {
  return STATES[mongoose.connection.readyState] ?? 'down';
}
