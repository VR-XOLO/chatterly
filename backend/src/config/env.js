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

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(0).max(65535).default(4100),
    MONGODB_URI: z
      .string({ error: 'is missing' })
      .regex(/^mongodb(\+srv)?:\/\//, 'must start with mongodb:// or mongodb+srv://'),
    CLIENT_ORIGIN: originList.default(['http://localhost:5180']),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    // Signs access tokens. Changing it only forces every client to refresh once.
    JWT_ACCESS_SECRET: z.string({ error: 'is missing' }).min(32, 'needs at least 32 characters'),
    // Uploads are switched off while these are empty.
    CLOUDINARY_CLOUD_NAME: z.string().optional(),
    CLOUDINARY_API_KEY: z.string().optional(),
    CLOUDINARY_API_SECRET: z.string().optional(),
    // GIFs are switched off while this is empty. Browsers get it, see gif.routes.js.
    KLIPY_API_KEY: z.string().optional(),
    // AI is switched off while the key is empty.
    GOOGLE_GEMINI_API_KEY: z.string().optional(),
    GEMINI_MODEL: z.string().default('gemini-3.5-flash-lite'),
    // On the free tier, Google uses what is sent. The app tells people which one it is.
    GEMINI_TIER: z.enum(['free', 'paid']).default('free'),
    // Requests per day, counted from midnight Pacific time like Google's own limits.
    AI_DAILY_LIMIT_PER_PERSON: z.coerce.number().int().min(1).default(30),
    AI_DAILY_LIMIT: z.coerce.number().int().min(1).default(300),
    // How many proxies in front of us to believe when reading the visitor's IP address.
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
    // The E2E tests register many people from one address, so they switch this off.
    RATE_LIMITS: z.enum(['on', 'off']).default('on'),
    // Set by Render. Lets the health check say which commit is live.
    RENDER_GIT_COMMIT: z.string().optional(),
  })
  .refine(
    (env) =>
      new Set(
        [env.CLOUDINARY_CLOUD_NAME, env.CLOUDINARY_API_KEY, env.CLOUDINARY_API_SECRET].map(Boolean),
      ).size === 1,
    { path: ['CLOUDINARY_*'], message: 'fill in all three, or none' },
  )
  .refine((env) => env.NODE_ENV !== 'production' || env.RATE_LIMITS === 'on', {
    path: ['RATE_LIMITS'],
    message: 'must stay on in production',
  })
  // Otherwise all visitors look like one, and share its rate limits.
  .refine((env) => env.NODE_ENV !== 'production' || env.TRUST_PROXY_HOPS > 0, {
    path: ['TRUST_PROXY_HOPS'],
    message: 'must be at least 1 in production, because Render is a proxy',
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
