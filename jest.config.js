/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  testMatch: ['**/*.test.ts'],
  // Unit tests are fully mocked and DB/Redis-free; integration tests (which
  // need real services) run separately via `pnpm test:integration`.
  testPathIgnorePatterns: ['/node_modules/', '/integration/'],
  clearMocks: true,
};
