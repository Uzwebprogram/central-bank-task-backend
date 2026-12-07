import { createHash } from 'node:crypto';
import { z } from 'zod';

const flag = (fallback: 'true' | 'false') =>
  z
    .enum(['true', 'false'])
    .default(fallback)
    .transform((value) => value === 'true');
const bool = flag('true');

const baseSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),

  DATABASE_URL: z.string().url(),

  PUBLIC_URL: z.string().url(),

  KEYCLOAK_INTERNAL_URL: z.string().url(),
  KEYCLOAK_PUBLIC_URL: z.string().url(),
  KEYCLOAK_REALM: z.string().min(1).default('urm'),
  KEYCLOAK_CLIENT_ID: z.string().min(1).default('urm-web'),
  KEYCLOAK_CLIENT_SECRET: z.string().min(16),
  KEYCLOAK_ADMIN_CLIENT_ID: z.string().min(1).default('urm-admin'),
  KEYCLOAK_ADMIN_CLIENT_SECRET: z.string().min(16),

  SESSION_ENC_KEY: z
    .string()
    .refine((value) => Buffer.from(value, 'base64').length === 32 || value.length >= 32, {
      message: 'must be 32 bytes as base64 or a random string of at least 32 characters',
    })
    .transform((value) =>
      Buffer.from(value, 'base64').length === 32
        ? value
        : createHash('sha256').update(value).digest('base64'),
    ),
  SESSION_IDLE_MINUTES: z.coerce.number().int().positive().default(30),
  SESSION_MAX_HOURS: z.coerce.number().int().positive().default(10),
  COOKIE_SECURE: bool,

  SWAGGER_ENABLED: flag('false'),
  SWAGGER_USER: z.string().min(1).optional(),
  SWAGGER_PASSWORD: z.string().min(12).optional(),

  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(1),
  BROWSER_LOGOUT: flag('false'),
  SEED_ON_START: flag('false'),
});

export const envSchema = baseSchema.superRefine((env, ctx) => {
  if (!env.SWAGGER_ENABLED) return;
  for (const key of ['SWAGGER_USER', 'SWAGGER_PASSWORD'] as const) {
    if (!env[key])
      ctx.addIssue({ code: 'custom', path: [key], message: 'required when SWAGGER_ENABLED=true' });
  }
});

export type Env = z.infer<typeof envSchema>;

export function validateEnv(raw: Record<string, unknown>): Env {
  const result = envSchema.safeParse(raw);
  if (!result.success) {
    const lines = result.error.issues.map((issue) => `  ${issue.path.join('.')}: ${issue.message}`);
    throw new Error(`Invalid environment configuration:\n${lines.join('\n')}`);
  }
  return result.data;
}
