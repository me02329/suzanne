import { defineConfig } from 'vitest/config';

// Ne jamais hériter de la base applicative, même si dotenv la charge ensuite.
const url = process.env.TEST_DATABASE_URL;
if (!url || !/^postgres(?:ql)?:$/.test(new URL(url).protocol) || !/^\/[\w-]+_test$/.test(new URL(url).pathname)) {
  throw new Error('TEST_DATABASE_URL doit désigner une base PostgreSQL jetable dont le nom finit par _test.');
}
export default defineConfig({
  test: {
    env: { DATABASE_URL: url, APP_TOKEN: '' },
    include: ['backend/src/**/*.integration.test.ts'],
    setupFiles: ['backend/src/test/integrationSetup.ts'],
    fileParallelism: false,
    sequence: { concurrent: false },
    hookTimeout: 30_000,
    testTimeout: 30_000,
  },
});
