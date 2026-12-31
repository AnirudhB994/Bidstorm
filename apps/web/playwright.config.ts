import { defineConfig } from '@playwright/test'

const ci = Boolean(process.env.CI)

export default defineConfig({
  testDir: './e2e',
  testMatch: '*.e2e.ts', // Vitest would also run *.test.ts and *.spec.ts
  forbidOnly: ci,
  use: {
    baseURL: 'http://localhost:5173',
    // CI installs Playwright's own Chromium; a laptop uses the Edge it already has
    channel: ci ? undefined : 'msedge',
    trace: 'retain-on-failure',
  },
  // Both ports must be free, so the tests never run against the development databases
  webServer: [
    {
      command: 'node test/e2eServer.ts',
      cwd: '../../services/core',
      url: 'http://localhost:4001/health/ready',
      timeout: 120_000,
      reuseExistingServer: false,
    },
    { command: 'pnpm dev', url: 'http://localhost:5173', reuseExistingServer: false },
  ],
})
