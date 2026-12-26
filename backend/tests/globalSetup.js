import { startMemoryMongo } from '../scripts/memoryMongo.js';

/** One MongoDB for the whole run. The first run ever downloads it, which takes a few minutes. */
export default async function setup(project) {
  const mongo = await startMemoryMongo();
  project.provide('mongoUri', mongo.getUri());
  return () => mongo.stop({ doCleanup: true, force: true });
}
