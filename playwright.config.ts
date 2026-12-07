import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 30_000,
  use: { baseURL: 'http://localhost:4173', trace: 'retain-on-failure' },
  projects: [{
    name: 'chromium',
    use: {
      ...devices['Desktop Chrome'],
      viewport: { width: 1440, height: 900 },
      // Permet d'utiliser un Chrome déjà installé (ex. PW_CHROMIUM_PATH=/usr/bin/google-chrome).
      launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
    },
  }],
  webServer: { command: 'npm run preview', url: 'http://localhost:4173/RoadMap/', reuseExistingServer: !process.env.CI },
});
