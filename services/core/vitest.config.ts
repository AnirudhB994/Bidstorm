import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    globalSetup: './test/globalSetup.ts',
    setupFiles: './test/setup.ts',
    env: { JWT_SECRET: 'test-secret-test-secret-test-secret', ANTI_SNIPE_SECONDS: '120' },
  },
})
