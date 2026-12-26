import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const envFile = fileURLToPath(new URL('../../.env', import.meta.url));

const originList = z
  .string()
  .transform((value) =>
    value
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
  )
  .pipe(z.array(z.url({ protocol: /^https?$/ })).min(1));

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(0).max(65535).default(4100),
  MONGODB_URI: z
    .string({ error: 'is missing' })
    .regex(/^mongodb(\+srv)?:\/\//, 'must start with mongodb:// or mongodb+srv://'),
  CLIENT_ORIGIN: originList.default(['http://localhost:5180']),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  // Set by Render. Lets the health check say which commit is live.
  RENDER_GIT_COMMIT: z.string().optional(),
});

export class EnvError extends Error {
  name = 'EnvError';
}

/** Checks the settings once at startup, so a typo fails here and not on the first request. */
export function parseEnv(source) {
  // An empty value in .env means "not set".
  const values = Object.fromEntries(Object.entries(source).filter(([, value]) => value !== ''));
  const result = schema.safeParse(values);

  if (!result.success) {
    const problems = result.error.issues.map((issue) => `  ${issue.path[0]}: ${issue.message}`);
    throw new EnvError(
      `These settings need fixing, in backend/.env or in the Environment tab on Render. See backend/.env.example.\n${problems.join('\n')}`,
    );
  }

  return Object.freeze(result.data);
}

/** Reads backend/.env if it exists. Variables that are already set win over the file. */
export function loadEnv() {
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  return parseEnv(process.env);
}
