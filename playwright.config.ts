import { defineConfig } from '@playwright/test'

export default defineConfig({
  workers: 2,
  testDir: './e2e',
  use: {
    baseURL: 'http://127.0.0.1:4197',
    channel: process.env.PW_CHANNEL,
    screenshot: 'only-on-failure',
  },
  projects: [375, 1280].map(width => ({ name: String(width), use: { viewport: { width, height: 850 } } })),
  webServer: {
    command: 'npm start',
    env: { WEDDING_DB: ':memory:', HOST: '127.0.0.1', PORT: '4197' },
    url: 'http://127.0.0.1:4197',
  },
})
