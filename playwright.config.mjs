import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/browser',
  // Workspace-only flows use their feature-enabled server in playwright.forms.config.mjs.
  testIgnore: ['custom-forms.spec.mjs', 'certificates.spec.mjs', 'sitewide-learning.spec.mjs'],
  workers: process.env.CI ? 2 : 1,
  reporter: process.env.CI
    ? [['list'], ['json', { outputFile: 'test-results/browser-results.json' }]]
    : 'list',
  timeout: 20000,
  use: {
    ...devices['iPhone 13'],
    browserName: 'chromium',
    baseURL: 'http://127.0.0.1:4319',
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
    },
    screenshot: 'only-on-failure',
  },
  webServer: {
    reuseExistingServer: !process.env.CI,
    command: 'npm run dev -- --host 127.0.0.1 --port 4319',
    url: 'http://127.0.0.1:4319',
    env: {
      VITE_SUPABASE_URL: 'http://127.0.0.1:4319/preview-api',
      VITE_SUPABASE_ANON_KEY: 'local-browser-test',
    },
  },
});
