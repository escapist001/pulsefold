import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests/e2e',
  workers: 1,
  timeout: process.env.CI ? 90000 : 45000,
  expect: { timeout: process.env.CI ? 15000 : 5000 },
  use: {
    baseURL: process.env.APP_URL ?? 'http://127.0.0.1:5194/',
    locale: 'en-US',
    viewport: { width: 1440, height: 940 },
    channel: process.env.CI ? 'chromium' : 'chrome',
    launchOptions: { args: ['--enable-unsafe-swiftshader'] },
    trace: 'retain-on-failure',
  },
  webServer: process.env.APP_URL
    ? undefined
    : {
        command: process.env.CI
          ? 'npm run preview -- --host 127.0.0.1 --port 5194 --strictPort'
          : 'npm run dev -- --host 127.0.0.1 --port 5194 --strictPort',
        url: 'http://127.0.0.1:5194/',
        reuseExistingServer: !process.env.CI,
      },
})
