import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { MongoMemoryReplSet } from 'mongodb-memory-server-core';

const root = fileURLToPath(new URL('../.mongo-tmp/', import.meta.url));

function isRunning(pid) {
  try {
    process.kill(pid, 0); // Signal 0 only asks whether the process exists.
    return true;
  } catch (err) {
    return err.code === 'EPERM';
  }
}

/** A killed process cannot tidy up after itself, so the next one does it. */
function removeLeftovers() {
  for (const name of readdirSync(root)) {
    if (isRunning(Number(name))) continue;
    try {
      rmSync(`${root}${name}`, { recursive: true, force: true });
    } catch {
      // Its MongoDB is still closing. The next start gets it.
    }
  }
}

/** Starts a throwaway MongoDB. One node, but a replica set, because transactions need that. */
export async function startMemoryMongo() {
  const dbPath = `${root}${process.pid}`;
  mkdirSync(root, { recursive: true });
  removeLeftovers();
  mkdirSync(dbPath, { recursive: true });

  return MongoMemoryReplSet.create({
    replSet: {
      count: 1,
      // MongoDB reserves 200 MB for its log by default.
      args: ['--wiredTigerEngineConfigString', 'log=(file_max=5MB,prealloc=false)'],
    },
    instanceOpts: [{ dbPath }],
  });
}
