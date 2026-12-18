/**
 * No connection (owner, 2026-11-30: offline first). The board and its levels
 * open from the service worker's cache; a learner whose pass runs is not
 * locked out because the phone kept their pass; a school's dashboard keeps
 * what it last showed, says it is offline, and refuses a change rather than
 * keeping it for later.
 *
 * The service worker runs only in a production build, so the first two run
 * against the built app (CI, or `E2E_BUILT=1` with `CI=1` locally after
 * `npm run build`); the dashboard one runs everywhere.
 */
import { type Page } from "@playwright/test";

import { newLearner, signInWithPassword } from "../support/flows";
import { expect, say, test } from "../support/teach";

const BUILT = Boolean(process.env.CI || process.env.E2E_BUILT);

/** The service worker is installed and its files are saved. */
async function workerReady(page: Page) {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
}

/**
 * The worker has saved this page (behind the wall: saved once someone is
 * signed in, the "save-private" message in `public/sw.js`).
 */
async function pageSaved(page: Page, path: string) {
  await expect
    .poll(
      () =>
        page.evaluate(async (url) => Boolean(await caches.match(url)), path),
      { timeout: 60_000 },
    )
    .toBe(true);
}

test.describe("the board offline", () => {
  test.skip(!BUILT, "needs the built app: the service worker is off in dev");

  test("the board and a level it has seen open with no connection", async ({
    page,
    context,
  }) => {
    // Accounts are required (owner, 2026-12-04): the game is behind the wall.
    await page.goto("/");
    await newLearner(page, "offline");
    await page.goto("/model-town-board");
    await say(
      page,
      "Learner",
      "Opens the board once: the app saves itself for offline",
    );
    await workerReady(page);
    await pageSaved(page, "/model-town-board/play");
    // The board's files, saved once someone is signed in ("save-private").
    await pageSaved(page, "/sw-board.json");
    // A public page is kept once it is seen with the worker running (the
    // first open above came before the worker took over).
    await page.goto("/model-town-board");
    await page.goto("/model-town-board/levels");
    await expect(
      page
        .getByRole("link", { name: /Kerbs, the central reserve and the gap/ })
        .first(),
    ).toBeVisible();

    await context.setOffline(true);
    await page.goto("/model-town-board");
    await expect(page).not.toHaveTitle(/offline/i);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.goto("/model-town-board/levels");
    await expect(
      page
        .getByRole("link", { name: /Kerbs, the central reserve and the gap/ })
        .first(),
    ).toBeVisible();
    // A level, from the game's page saved once signed in.
    await page.goto("/model-town-board/play?level=kerbs");
    await expect(page.getByRole("button", { name: "Next card" })).toBeVisible();
    await context.setOffline(false);
  });

  test("a learner whose pass runs is not locked out with no connection", async ({
    page,
    context,
  }) => {
    await page.goto("/model-town-board");
    await signInWithPassword(page, "dan@learner.test");
    await say(
      page,
      "Learner",
      "A learner with their own pass signs in and opens level 15",
    );
    await workerReady(page);
    // Level 15 is past the free levels: open with dan's own pass.
    await page.goto("/model-town-board/play?level=drive-left");
    await expect(page.getByText("Turn left").first()).toBeVisible({
      timeout: 60_000,
    });
    await expect(
      page.getByRole("heading", { name: "Level 15 needs a pass" }),
    ).toHaveCount(0);

    await context.setOffline(true);
    await say(page, "Learner", "Loses the connection");
    await page.reload();
    await expect(page.getByText("Turn left").first()).toBeVisible({
      timeout: 60_000,
    });
    // The pass kept on the phone: no wall while there is no way to check.
    await page.waitForTimeout(2000);
    await expect(
      page.getByRole("heading", { name: "Level 15 needs a pass" }),
    ).toHaveCount(0);
    await context.setOffline(false);
  });
});

test("a school's dashboard offline keeps its screen, says so, and refuses a change", async ({
  page,
  context,
}) => {
  await page.goto("/guides");
  await signInWithPassword(page, "owner@heltz.test");
  await say(page, "Owner", "Opens Students, the invites list");
  await page.goto("/school");
  const menu = page.getByRole("navigation", { name: "School" });
  await menu.getByRole("link", { name: "Students" }).click();
  await page.getByRole("tab", { name: "Invites and passes" }).click();
  const brian = page
    .getByRole("listitem")
    .filter({ hasText: "brian@learner.test" });
  await expect(brian).toBeVisible();

  await context.setOffline(true);
  await expect(
    page.getByText(/You're offline\. Showing what you last saw/),
  ).toBeVisible();
  // What it showed stays.
  await expect(brian).toBeVisible();
  // A change is refused, not kept to send hours later.
  await say(
    page,
    "Owner",
    "Taps Email again offline: refused, never sent hours later",
  );
  await brian.getByRole("button", { name: "Email again" }).click();
  await expect(
    page.getByText("You're offline. Connect to save this change."),
  ).toBeVisible();

  await context.setOffline(false);
  await expect(
    page.getByText(/You're offline\. Showing what you last saw/),
  ).toHaveCount(0);
  await expect(brian).toBeVisible();
});
