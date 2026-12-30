import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    globalSetup: './test/globalSetup.ts',
    env: { JWT_SECRET: 'test-secret-test-secret-test-secret' },
  },
})
