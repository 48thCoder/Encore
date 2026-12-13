import { defineConfig } from '@playwright/test'
import { randomUUID } from 'node:crypto'

const baseURL = 'http://127.0.0.1:4178'
process.env.UI_TEST_DB ??= 'encore_ui_' + randomUUID().replaceAll('-', '')

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  workers: 1,
  timeout: 35_000,
  use: {
    baseURL,
    viewport: { width: 1440, height: 1000 },
    channel: process.env.BROWSER_CHANNEL || 'chrome',
    actionTimeout: 5000,
    screenshot: 'only-on-failure'
  },
  webServer: {
    command: process.env.TEST_DEV ? 'node server/index.ts --dev' : 'node server/index.ts',
    url: baseURL,
    env: { DB_NAME: process.env.UI_TEST_DB, PORT: '4178' }
  }
})
