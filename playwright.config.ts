import { defineConfig, devices } from "@playwright/test";

import { localStack } from "./e2e/support/db";
import {
  APP_SERVER_ENV,
  FAKE_PAYSTACK_PORT,
  LOCAL_PAYSTACK_KEY,
  PERSONAS_ENV,
  PERSONAS_PORT,
  PORT,
} from "./e2e/support/env";

// End-to-end tests of the key flows in a real browser against the local
// Supabase stack (thinkrush `apps/e2e`). Chromium only, one worker: the specs
// sign real accounts in and share the demo seed.
//
// Four projects:
//   app       the first specs (`e2e/specs/*.spec.ts`), on 5730: locally the
//             dev server if it is up, else started; in CI the build
//   personas  each person's journey from start to finish
//             (`e2e/specs/personas/`), on 5739 with passes on, Paystack
//             answered by the local stand-in on 5751
//             (`e2e/support/fake-paystack.ts`; `npm run dev`'s when it runs),
//             whose webhooks go to the local Supabase's `payments` function.
//             Always its own server: a dev server started for something
//             else would not have these.
//   iphone-se the board course's lessons on an iPhone SE (375 x 548 as
//             Safari shows it; the journey at 667): every question fits between
//             the bars, every answer is a thumb's target
//             (`e2e/specs/board-lessons.spec.ts`)
//   phone, phone-personas
//             the journeys DriveRush is built for, again on a phone's screen
//             (a Pixel 7: touch, a narrow screen, a mobile browser): signing
//             up, reading a level, progress, buying a pass, joining a
//             school by its code, looking after the account, a school
//             following practice, a branch admin's day, the paywall, the
//             leaderboards, inviting a friend, a lesson's scene.
//
// `npm run test:e2e` runs both; `npx playwright test --project personas` one.
//
// Watching (the tests teach: `e2e/support/teach.ts`, `e2e/README.md`):
//   npm run e2e:teach -- <spec>   a real browser, slowed down, a caption for
//                                 each step: who is acting and what they do
//   npm run e2e:ui                Playwright's UI: pick a test, step through
//                                 it, see every screen it passed through
const CI = !!process.env.CI;
const TEACHING = !!process.env.E2E_TEACH;

export default defineConfig({
  testDir: "./e2e/specs",
  // The specs' own schools and accounts are removed after the run.
  globalTeardown: "./e2e/support/global-teardown.ts",
  fullyParallel: false,
  workers: 1,
  retries: CI && !TEACHING ? 1 : 0,
  forbidOnly: CI,
  reporter: CI ? [["list"], ["html", { open: "never" }]] : "list",
  // Slowed down to watch, a journey takes minutes.
  timeout: TEACHING ? 15 * 60_000 : 90_000,
  expect: { timeout: TEACHING ? 45_000 : 15_000 },
  use: {
    ...devices["Desktop Chrome"],
    trace: CI ? "on-first-retry" : "retain-on-failure",
    ...(TEACHING
      ? {
          // E2E_HEADLESS=1: teaching captions without a window (screenshots).
          headless: Boolean(process.env.E2E_HEADLESS),
          launchOptions: { slowMo: Number(process.env.E2E_SLOWMO ?? 350) },
        }
      : {}),
  },
  projects: [
    {
      name: "app",
      testIgnore: /personas\/|board-lessons\.spec\.ts$/,
      use: { baseURL: `http://localhost:${PORT}` },
    },
    // The board course's lessons on the small phone most learners have
    // (owner, 2026-12-04): an iPhone SE's screen and touch, in Chromium.
    {
      name: "iphone-se",
      testMatch: /\/board-lessons\.spec\.ts$/,
      use: {
        ...devices["iPhone SE"],
        defaultBrowserType: "chromium",
        baseURL: `http://localhost:${PORT}`,
      },
    },
    {
      name: "personas",
      testMatch: /personas\/.*\.spec\.ts/,
      use: { baseURL: `http://localhost:${PERSONAS_PORT}` },
    },
    {
      name: "phone",
      testMatch:
        /\/(sign-in|learner-basics|progress|landing|course-pages)\.spec\.ts$/,
      use: { ...devices["Pixel 7"], baseURL: `http://localhost:${PORT}` },
    },
    {
      name: "phone-personas",
      testMatch:
        /personas\/(learner-buys-a-pass|learner-subscribes|learner-account|school-follows-practice|branch-admin-runs-students|paywall|leaderboards|learner-invites-a-friend|watch-first)\.spec\.ts$/,
      use: {
        ...devices["Pixel 7"],
        baseURL: `http://localhost:${PERSONAS_PORT}`,
      },
    },
  ],
  webServer: [
    {
      command: CI
        ? `PORT=${PORT} npm run start`
        : `npx react-router dev --port ${PORT} --strictPort`,
      url: `http://localhost:${PORT}`,
      reuseExistingServer: !CI,
      env: APP_SERVER_ENV,
      timeout: 180_000,
    },
    {
      command: "npx tsx e2e/support/fake-paystack.ts",
      url: `http://127.0.0.1:${FAKE_PAYSTACK_PORT}/__test/state`,
      // One stand-in on this computer: `npm run dev`'s when it runs.
      reuseExistingServer: true,
      env: {
        FAKE_PAYSTACK_PORT: String(FAKE_PAYSTACK_PORT),
        PAYSTACK_SECRET_KEY: LOCAL_PAYSTACK_KEY,
        APP_WEBHOOK_URL: `${localStack().url}/functions/v1/payments/webhook`,
      },
      timeout: 30_000,
    },
    {
      command: CI
        ? `PORT=${PERSONAS_PORT} npm run start`
        : `npx react-router dev --port ${PERSONAS_PORT} --strictPort`,
      url: `http://localhost:${PERSONAS_PORT}`,
      reuseExistingServer: false,
      env: PERSONAS_ENV,
      timeout: 180_000,
    },
  ],
});
