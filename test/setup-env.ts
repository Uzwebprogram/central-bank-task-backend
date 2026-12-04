import { randomBytes } from 'node:crypto';

Object.assign(process.env, {
  NODE_ENV: 'test',
  LOG_LEVEL: 'error',
  DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'postgres://postgres@localhost:5433/urm_test',
  PUBLIC_URL: 'http://urm.test',
  KEYCLOAK_INTERNAL_URL: 'http://keycloak.test/auth',
  KEYCLOAK_PUBLIC_URL: 'http://urm.test/auth',
  KEYCLOAK_CLIENT_SECRET: 'test-client-secret-0001',
  KEYCLOAK_ADMIN_CLIENT_SECRET: 'test-admin-secret-0001',
  SESSION_ENC_KEY: randomBytes(32).toString('base64'),
  COOKIE_SECURE: 'false',
  SWAGGER_ENABLED: 'false',
  ADMIN_EMAIL: 'admin@bank.uz',
  ADMIN_PASSWORD: 'Demo@2026',
});
