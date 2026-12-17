import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  use: {
    baseURL: 'http://127.0.0.1:4197',
    channel: process.env.PW_CHANNEL,
    screenshot: 'only-on-failure',
  },
  projects: [375, 1280].map(width => ({ name: String(width), use: { viewport: { width, height: 850 } } })),
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4197 --strictPort',
    url: 'http://127.0.0.1:4197',
  },
})
