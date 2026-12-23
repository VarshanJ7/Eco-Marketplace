import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Tests empty this database, so it is separate from the one used for development.
    env: {
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'postgresql://putra:putra@localhost:5432/putramarket_test',
      JWT_SECRET: 'test-secret-that-is-only-used-in-automated-tests',
      OPENAI_API_KEY: 'test-key',
      OPENAI_BASE_URL: 'http://127.0.0.1:4999/v1',
      CLOUDINARY_URL: '',
    },
    globalSetup: './tests/setup.ts',
    fileParallelism: false,
    testTimeout: 20_000,
  },
});
