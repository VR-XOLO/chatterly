/**
 * Runs the API on a throwaway MongoDB, for E2E tests and for working without Atlas.
 * It is a one-node replica set because transactions need one. Data is gone when it stops.
 *
 * --sample-data      adds people and chats
 * --messages=10000   adds one long chat as well
 */
import { randomBytes } from 'node:crypto';
import { parseArgs } from 'node:util';
import { createStorage } from '../src/config/cloudinary.js';
import { createModel } from '../src/config/gemini.js';
import { start } from '../src/start.js';
import { createFakeModel } from './fakeModel.js';
import { createLocalStorage } from './localStorage.js';
import { startMemoryMongo } from './memoryMongo.js';
import { addSampleData, SAMPLE_PASSWORD } from './sampleData.js';

const { values: options } = parseArgs({
  options: { 'sample-data': { type: 'boolean' }, messages: { type: 'string', default: '0' } },
});

const mongo = await startMemoryMongo();

process.env.MONGODB_URI = mongo.getUri('chatterly');
process.env.JWT_ACCESS_SECRET ??= randomBytes(32).toString('hex');
// The E2E tests must not need any keys, or use up someone's account.
const filesPort = process.env.LOCAL_FILES_PORT;
await start(
  filesPort
    ? { createStorage: () => createLocalStorage(filesPort), createModel: createFakeModel }
    : { createStorage, createModel },
);

if (options['sample-data']) {
  await addSampleData({ messages: Number(options.messages) });
  process.stdout.write(
    `Sample data is ready. Sign in as priya@example.com with "${SAMPLE_PASSWORD}".\n`,
  );
}

// start.js ends the process itself, so stop MongoDB on the way out.
process.on('exit', () => {
  for (const server of mongo.servers) server.instanceInfo?.instance.mongodProcess?.kill();
});
