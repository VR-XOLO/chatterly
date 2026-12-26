import { MongoMemoryReplSet } from 'mongodb-memory-server-core';

/** One MongoDB for the whole run. The first run ever downloads it, which takes a few minutes. */
export default async function setup(project) {
  const mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  project.provide('mongoUri', mongo.getUri());
  return () => mongo.stop();
}
