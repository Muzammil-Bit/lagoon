import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  timeout: 20_000,
  fullyParallel: true,
  workers: 4,
  use: { baseURL: 'http://localhost:4179', channel: 'chrome', viewport: { width: 1280, height: 760 } },
  webServer: { command: 'npm run build && npm run preview -- --port 4179 --strictPort', url: 'http://localhost:4179' },
})
