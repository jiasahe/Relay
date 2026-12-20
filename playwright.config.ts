import { defineConfig, devices } from '@playwright/test';

// Vite 8 refuses a second dev server for the same project, so e2e runs against the production build.
// The live tests run the real Relay server (isolated in-memory SQLite) serving that build on :4182.
// A recording preview may already be serving the freshly built dist on port 4180.
const preview = process.env.RELAY_PREVIEW === '1';
const baseURL = preview ? 'http://localhost:4180' : 'http://localhost:4181';
export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  fullyParallel: true,
  reporter: [['list'], ['json', { outputFile: 'test-results/e2e.json' }]],
  use: { baseURL, trace: 'retain-on-failure' },
  webServer: [
    { command: 'npx vite build && npx vite preview --port ' + (preview ? 4180 : 4181) + ' --strictPort', url: baseURL, reuseExistingServer: preview, timeout: 120_000 },
    { command: 'PORT=4182 RELAY_DB=:memory: RELAY_STATIC=dist node --disable-warning=ExperimentalWarning --import tsx server/index.ts', url: 'http://localhost:4182/api/health', reuseExistingServer: false, timeout: 120_000 },
  ],
  projects: [
    { name: 'desktop', testIgnore: /live\.spec/, use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'mobile', testIgnore: /live\.spec/, use: { ...devices['Pixel 5'] } },
    { name: 'live', testMatch: /live\.spec/, fullyParallel: false, use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:4182', viewport: { width: 1280, height: 860 } } },
  ],
});
