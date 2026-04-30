import { defineConfig } from 'vitest/config';

// Fast unit tests — no live worker, no secrets, runs on every PR (fork or not).
// The integration test (tests/cms-crud.test.ts) lives in vitest.config.ts and
// runs in a separate workflow that only fires on trusted contexts.
export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    exclude: ['node_modules', 'tests/cms-crud.test.ts'],
    testTimeout: 10_000,
    reporters: 'verbose',
  },
});
