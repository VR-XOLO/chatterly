import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globalSetup: './tests/globalSetup.js',
    include: ['tests/**/*.test.js'],
    restoreMocks: true,
    // The full check runs the browser tests at the same time, which slows these down.
    testTimeout: 15_000,
    expect: { poll: { timeout: 10_000 } },
  },
});
