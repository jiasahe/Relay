import { defineConfig, devices } from '@playwright/test';

// Vite 8 refuses a second dev server for the same project, so e2e runs against the production build.
// The live tests run the real Relay server (fresh SQLite file) serving that build on :4182.
export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  fullyParallel: true,
  reporter: [['list'], ['json', { outputFile: 'test-results/e2e.json' }]],
  use: { baseURL: 'http://localhost:4181', trace: 'retain-on-failure' },
  webServer: [
    { command: 'npx vite build && npx vite preview --port 4181 --strictPort', url: 'http://localhost:4181', reuseExistingServer: false, timeout: 120_000 },
    { command: 'rm -f data/e2e.db data/e2e.db-* && PORT=4182 RELAY_DB=data/e2e.db RELAY_STATIC=dist node --disable-warning=ExperimentalWarning --import tsx server/index.ts', url: 'http://localhost:4182/api/health', reuseExistingServer: false, timeout: 120_000 },
  ],
  projects: [
    { name: 'desktop', testIgnore: /live\.spec/, use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'mobile', testIgnore: /live\.spec/, use: { ...devices['Pixel 5'] } },
    { name: 'live', testMatch: /live\.spec/, fullyParallel: false, use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:4182', viewport: { width: 1280, height: 860 } } },
  ],
});
