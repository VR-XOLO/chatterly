/**
 * Runs the API on a throwaway MongoDB, for E2E tests and for working without Atlas.
 * It is a one-node replica set because transactions need one. Data is gone when it stops.
 */
import { MongoMemoryReplSet } from 'mongodb-memory-server-core';

const mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });

process.env.MONGODB_URI = mongo.getUri('chatterly');
await import('../src/server.js');

// server.js ends the process itself, so stop MongoDB on the way out.
process.on('exit', () => {
  for (const server of mongo.servers) server.instanceInfo?.instance.mongodProcess?.kill();
});
