import { defineConfig, devices } from '@playwright/test'

import { BASE_URL } from './tests/env'

/**
 * Runs the built frontend served by the real backend (the same one-process topology as the
 * Windows deploy) against a fresh SQLite database. See README.md.
 */
export default defineConfig({
  testDir: './tests',
  // One server and database are shared, so tests run one at a time in a fixed order.
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  timeout: 30_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'node scripts/start-server.mjs',
    url: `${BASE_URL}/api/v1/health/ready`,
    reuseExistingServer: false,
    timeout: 180_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
})
