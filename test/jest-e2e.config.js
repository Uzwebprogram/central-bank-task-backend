module.exports = {
  rootDir: '..',
  testRegex: 'test/.*\\.e2e-spec\\.ts$',
  transform: { '^.+\\.ts$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.json' }] },
  moduleFileExtensions: ['ts', 'js', 'json'],
  testEnvironment: 'node',
  setupFiles: ['<rootDir>/test/setup-env.ts'],
  moduleNameMapper: {
    '^openid-client$': '<rootDir>/test/stubs/esm-stub.ts',
    '^jose$': '<rootDir>/test/stubs/esm-stub.ts',
    '^@keycloak/keycloak-admin-client$': '<rootDir>/test/stubs/esm-stub.ts',
  },
  testTimeout: 30000,
};
