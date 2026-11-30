import { defineConfig, devices } from "@playwright/test";

import {
  FAKE_PAYSTACK_PORT,
  PERSONAS_ENV,
  PERSONAS_PORT,
} from "./e2e/support/env";

// End-to-end tests of the key flows in a real browser against the local
// Supabase stack (thinkrush `apps/e2e`). Chromium only, one worker: the specs
// sign real accounts in and share the demo seed.
//
// Two projects:
//   app       the first specs (`e2e/specs/*.spec.ts`), on 5730: locally the
//             dev server if it is up, else started; in CI the build
//   personas  each person's journey from start to finish
//             (`e2e/specs/personas/`), on 5739 with passes on, Paystack
//             answered by a local fake on 5738 (`e2e/support/fake-paystack.ts`)
//             and the nightly job's secret. Always its own server: a dev
//             server started for something else would not have these.
//
// `npm run test:e2e` runs both; `npx playwright test --project personas` one.
const CI = !!process.env.CI;
const PORT = 5730;

export default defineConfig({
  testDir: "./e2e/specs",
  // The specs' own schools and accounts are removed after the run.
  globalTeardown: "./e2e/support/global-teardown.ts",
  fullyParallel: false,
  workers: 1,
  retries: CI ? 1 : 0,
  forbidOnly: CI,
  reporter: CI ? [["list"], ["html", { open: "never" }]] : "list",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  use: {
    ...devices["Desktop Chrome"],
    trace: CI ? "on-first-retry" : "retain-on-failure",
  },
  projects: [
    {
      name: "app",
      testIgnore: /personas\//,
      use: { baseURL: `http://localhost:${PORT}` },
    },
    {
      name: "personas",
      testMatch: /personas\/.*\.spec\.ts/,
      use: { baseURL: `http://localhost:${PERSONAS_PORT}` },
    },
  ],
  webServer: [
    {
      command: CI ? `PORT=${PORT} npm run start` : "npm run dev",
      url: `http://localhost:${PORT}`,
      reuseExistingServer: !CI,
      timeout: 180_000,
    },
    {
      command: "npx tsx e2e/support/fake-paystack.ts",
      url: `http://127.0.0.1:${FAKE_PAYSTACK_PORT}/__test/state`,
      reuseExistingServer: false,
      env: {
        FAKE_PAYSTACK_PORT: String(FAKE_PAYSTACK_PORT),
        PAYSTACK_SECRET_KEY: PERSONAS_ENV.PAYSTACK_SECRET_KEY,
        PAYSTACK_WEBHOOK_SECRET: PERSONAS_ENV.PAYSTACK_WEBHOOK_SECRET,
        APP_WEBHOOK_URL: `http://localhost:${PERSONAS_PORT}/api/webhooks/paystack`,
      },
      timeout: 30_000,
    },
    {
      command: CI
        ? `PORT=${PERSONAS_PORT} npm run start`
        : `npm run dev -- --port ${PERSONAS_PORT} --strictPort`,
      url: `http://localhost:${PERSONAS_PORT}`,
      reuseExistingServer: false,
      env: PERSONAS_ENV,
      timeout: 180_000,
    },
  ],
});
