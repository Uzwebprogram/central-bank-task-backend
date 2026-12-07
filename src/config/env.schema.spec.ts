import { validateEnv } from './env.schema';

const base = {
  DATABASE_URL: 'postgres://u:p@localhost:5432/db',
  PUBLIC_URL: 'http://localhost:8080',
  KEYCLOAK_INTERNAL_URL: 'http://keycloak:8080/auth',
  KEYCLOAK_PUBLIC_URL: 'http://localhost:8080/auth',
  KEYCLOAK_CLIENT_SECRET: 'x'.repeat(16),
  KEYCLOAK_ADMIN_CLIENT_SECRET: 'x'.repeat(16),
  SESSION_ENC_KEY: 'k'.repeat(32),
};

describe('validateEnv swagger settings', () => {
  it('keeps swagger off by default and needs no credentials then', () => {
    expect(validateEnv(base).SWAGGER_ENABLED).toBe(false);
  });

  it('requires a user and password when swagger is on', () => {
    expect(() => validateEnv({ ...base, SWAGGER_ENABLED: 'true' })).toThrow(
      /SWAGGER_USER: required[\s\S]*SWAGGER_PASSWORD: required/,
    );
  });

  it('rejects a short password', () => {
    expect(() =>
      validateEnv({
        ...base,
        SWAGGER_ENABLED: 'true',
        SWAGGER_USER: 'docs',
        SWAGGER_PASSWORD: 'short',
      }),
    ).toThrow(/SWAGGER_PASSWORD/);
  });

  it('accepts swagger with credentials', () => {
    const env = validateEnv({
      ...base,
      SWAGGER_ENABLED: 'true',
      SWAGGER_USER: 'docs',
      SWAGGER_PASSWORD: 'long-enough-password',
    });
    expect(env.SWAGGER_USER).toBe('docs');
  });
});
