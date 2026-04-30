import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    testTimeout: 30_000,
    hookTimeout: 30_000,
    // Integration tests hit a live worker — keep them serial so cleanup
    // ordering and rate limits stay predictable.
    fileParallelism: false,
    sequence: { concurrent: false },
    reporters: 'verbose',
  },
});
