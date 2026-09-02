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
  projects: [
    { name: 'iphone-se', use: { browserName: 'webkit', viewport: { width: 375, height: 667 } } },
    { name: 'iphone-14', use: { browserName: 'webkit', viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, ...phone } },
    { name: 'pixel-7', use: { browserName: 'chromium', viewport: { width: 412, height: 915 }, ...phone } },
    { name: 'android-small', use: { browserName: 'chromium', viewport: { width: 360, height: 740 }, ...phone } },
    { name: 'tablet', use: { browserName: 'chromium', viewport: { width: 768, height: 1024 } } },
  ],
})
