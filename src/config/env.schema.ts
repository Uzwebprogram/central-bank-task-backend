import { z } from 'zod';

const bool = z
  .enum(['true', 'false'])
  .default('true')
  .transform((value) => value === 'true');

export const envSchema = z.object({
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

  SESSION_ENC_KEY: z.string().refine((value) => Buffer.from(value, 'base64').length === 32, {
    message: 'must be 32 bytes encoded as base64 (openssl rand -base64 32)',
  }),
  SESSION_IDLE_MINUTES: z.coerce.number().int().positive().default(30),
  SESSION_MAX_HOURS: z.coerce.number().int().positive().default(10),
  COOKIE_SECURE: bool,

  SWAGGER_ENABLED: bool,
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
