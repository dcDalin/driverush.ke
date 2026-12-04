/**
 * The 3D with no connection (owner, 2026-12-04: offline first). The board's
 * table and a lesson's 3D scene, with their physics (Rapier, compiled from
 * the saved files), open from the service worker's cache: no request may
 * fail and the scene must come up, not its still picture.
 *
 * The service worker runs only in a production build, so this runs against
 * the built app (CI, or `E2E_BUILT=1` with `CI=1` locally after
 * `npm run build`). The lesson part needs a build with theory on
 * (`VITE_THEORY=on`); without it only the board is checked.
 */
import { type Page } from "@playwright/test";

import { newLearner } from "../support/flows";
import { expect, say, test } from "../support/teach";

const BUILT = Boolean(process.env.CI || process.env.E2E_BUILT);
const LESSON = "/theory/reading-the-road/stop-or-give-way";

/** The worker is running and has saved the board's files (on install). */
async function boardSaved(page: Page) {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
}

/** The worker has saved the theory course (its list is kept once all is in). */
async function theorySaved(page: Page) {
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          for (const name of await caches.keys()) {
            const cache = await caches.open(name);
            if (await cache.match("/sw-theory.json")) return true;
          }
          return false;
        }),
      { timeout: 120_000 },
    )
    .toBe(true);
}

/** Every request the page makes while offline must be answered. */
function failuresOf(page: Page): string[] {
  const failed: string[] = [];
  page.on("requestfailed", (request) => {
    const url = new URL(request.url());
    // Analytics are dropped offline on purpose (PostHog, through `/ingest`).
    if (url.origin !== new URL(page.url()).origin) return;
    if (url.pathname.startsWith("/ingest/")) return;
    failed.push(`${request.url()} (${request.failure()?.errorText ?? "?"})`);
  });
  return failed;
}

test.describe("the 3D offline", () => {
  test.skip(!BUILT, "needs the built app: the service worker is off in dev");
  // Saving the whole theory course for offline takes a while.
  test.setTimeout(240_000);

  test("the board's table and a lesson's scene draw with no connection", async ({
    page,
    context,
  }) => {
    // Accounts are required (owner, 2026-12-04): the game and the lessons
    // are behind the wall.
    await page.goto("/");
    await newLearner(page, "offline-3d");
    await page.goto("/model-town-board");
    await say(page, "Learner", "Opens the board: the app saves the 3D");
    await boardSaved(page);
    await page.goto("/model-town-board/play?level=kerbs");
    await expect(page.locator("canvas").first()).toBeVisible({
      timeout: 60_000,
    });
    // Theory is in the build only with `VITE_THEORY=on` (CI builds without
    // it): with no lesson to open, the board is checked alone.
    const lesson = await page.goto(LESSON);
    const theory = lesson?.status() !== 404;
    if (theory) {
      await expect(page.locator("[data-still-ready]").first()).toBeAttached({
        timeout: 60_000,
      });
      // The course page is what asks the worker to save the course
      // (`app/lib/lesson/theory-offline.ts`).
      await page.goto("/theory");
      await say(page, "Learner", "Opens the course: it is saved on the phone");
      await theorySaved(page);
    }

    await context.setOffline(true);
    const failed = failuresOf(page);
    await say(page, "Learner", "No connection: the table still comes up");
    await page.goto("/model-town-board/play?level=kerbs");
    await expect(page.locator("canvas").first()).toBeVisible({
      timeout: 60_000,
    });
    if (theory) {
      await say(page, "Learner", "And the lesson's 3D scene, physics and all");
      await page.goto(LESSON);
      await expect(page.locator("[data-still-ready]").first()).toBeAttached({
        timeout: 60_000,
      });
    }
    expect(failed).toEqual([]);
    await context.setOffline(false);
  });
});
