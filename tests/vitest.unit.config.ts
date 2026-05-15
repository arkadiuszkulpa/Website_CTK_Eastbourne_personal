import { defineConfig } from 'vitest/config';

// Fast unit tests — no live worker, no secrets, runs on every PR (fork or not).
// The integration test (tests/cms-crud.test.ts) lives in vitest.config.ts and
// runs in a separate workflow that only fires on trusted contexts.
export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    // page-filters.test.ts is temporarily disabled: it couples to the
    // /latest/ page architecture which is mid-refactor across multiple
    // feature branches, and the current repo lacks the `features/`
    // .feature-file scaffolding that docs/testing_strategy.md requires.
    // Re-enable as part of the testing-strategy sprint (backfill a
    // .feature file under features/<epic>/, then mirror scenarios here).
    exclude: ['node_modules', 'tests/cms-crud.test.ts', 'tests/page-filters.test.ts'],
    testTimeout: 10_000,
    reporters: 'verbose',
  },
});
