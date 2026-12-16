import { defineConfig, devices } from '@playwright/test';

// Vite 8 refuses a second dev server for the same project, so e2e runs against the production build.
export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  fullyParallel: true,
  reporter: [['list'], ['json', { outputFile: 'test-results/e2e.json' }]],
  use: { baseURL: 'http://localhost:4181', trace: 'retain-on-failure' },
  webServer: { command: 'npx vite build && npx vite preview --port 4181 --strictPort', url: 'http://localhost:4181', reuseExistingServer: false, timeout: 120_000 },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'mobile', use: { ...devices['Pixel 5'] } },
  ],
});
