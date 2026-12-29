import { defineConfig } from '@playwright/test';

// Layout tests: the website built for real (npm run build), with jobs from a stand-in database
// (e2e/fake-db.mjs), opened in Chromium at phone and desktop widths. npm run test:layout
const DB_PORT = 54329;
const PORT = 3100;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: `http://127.0.0.1:${PORT}`, browserName: 'chromium', trace: 'off' },
  // In order: the database answers before the build reads it.
  webServer: [
    { command: `node e2e/fake-db.mjs ${DB_PORT}`, url: `http://127.0.0.1:${DB_PORT}/health`, reuseExistingServer: false },
    {
      command: `npm run build && npx next start --port ${PORT} --hostname 127.0.0.1`,
      url: `http://127.0.0.1:${PORT}/jobs/`,
      timeout: 300_000,
      reuseExistingServer: false,
      env: {
        NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${DB_PORT}`,
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_layout_test',
        NEXT_TELEMETRY_DISABLED: '1',
      },
    },
  ],
});
