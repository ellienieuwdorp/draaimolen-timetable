import { defineConfig } from '@playwright/test'

const phone = { isMobile: true, hasTouch: true }

export default defineConfig({
  testDir: 'tests',
  timeout: 30000,
  retries: 0,
  reporter: 'list',
  use: { baseURL: 'http://localhost:4173', trace: 'retain-on-failure' },
  webServer: {
    command: 'npm run build && npm run preview',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 60000,
  },
  // The smallest phone per engine (where layout is tightest) plus a tablet, where all six stages fit.
  projects: [
    { name: 'iphone-se', use: { browserName: 'webkit', viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, ...phone } },
    { name: 'android-small', use: { browserName: 'chromium', viewport: { width: 360, height: 740 }, ...phone } },
    { name: 'tablet', use: { browserName: 'chromium', viewport: { width: 768, height: 1024 } } },
  ],
})
