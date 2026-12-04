// End-to-end tests (v3 R2). Chromium only, against the production build served by `vite preview`.
// Not part of `npm test`; run with `npm run e2e`.
import { defineConfig, devices } from '@playwright/test';
import { fileURLToPath } from 'node:url';
const PORT = 4173;
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export default defineConfig({
  testDir: '../../tests/e2e',
  outputDir: '../../test-results',
  testMatch: '**/*.spec.ts',
  fullyParallel: true,
  // axe on a full timeline page (200 rows) takes 20 s or more; this is a time budget, not a skipped rule.
  timeout: 90_000,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? [['list'], ['github']] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}/haunted-pipeline/`,
    reducedMotion: 'reduce', // deterministic screenshots and no animation races
    // v8: a first visit shows the start view. The specs written for the full simulator start with the stored
    // choice "full", as after "Open the full simulator"; tests/e2e/v8.spec.ts clears it.
    storageState: { cookies: [], origins: [{ origin: `http://localhost:${PORT}`, localStorage: [{ name: 'haunted-pipeline.view', value: 'full' }] }] },
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 720 } } }],
  webServer: {
    cwd: ROOT,
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/haunted-pipeline/`,
    reuseExistingServer: !process.env['CI'],
    timeout: 120_000,
  },
});
