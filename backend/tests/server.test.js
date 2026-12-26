import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { describe, expect, inject, it } from 'vitest';

const serverFile = fileURLToPath(new URL('../src/server.js', import.meta.url));

function startServer(env) {
  const child = spawn(process.execPath, [serverFile], {
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORT: '0',
      TRUST_PROXY_HOPS: '1',
      JWT_ACCESS_SECRET: 'x'.repeat(32),
      ...env,
    },
  });
  child.output = '';
  for (const stream of [child.stdout, child.stderr]) {
    stream.on('data', (chunk) => (child.output += chunk));
  }
  return child;
}

describe('server.js', () => {
  it('stops with a readable message when a setting is wrong', async () => {
    const child = startServer({ MONGODB_URI: 'not-a-uri' });
    const [code] = await once(child, 'close');
    expect(code).toBe(1);
    expect(child.output).toContain('MONGODB_URI: must start with mongodb://');
  });

  it('connects to the database and starts listening', async () => {
    const child = startServer({ MONGODB_URI: inject('mongoUri') });
    try {
      await expect.poll(() => child.output, { timeout: 10_000 }).toMatch(/API ready on port \d+/);
      const port = child.output.match(/API ready on port (\d+)/)[1];
      const res = await fetch(`http://localhost:${port}/api/health`);
      expect((await res.json()).data.database).toBe('up');
    } finally {
      child.kill();
      await once(child, 'close');
    }
  }, 15_000);
});
