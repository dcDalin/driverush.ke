/**
 * What a visitor and the wrong person meet (owner, 2026-12-04: accounts are
 * required): every product page, the school dashboard, the console and the
 * pass send a visitor to sign in and back after; the public pages (the
 * landing page, the board's and the signs' pages, the guides, the blog,
 * a sign's page) open signed out; a free learner's level 15 needs a pass;
 * a school that is not ready is not public; DriveRush staff are sent from a
 * school's dashboard to the console; a learner is not staff.
 */
import { signInWithPassword } from "../../support/flows";
import { expect, schoolId, test } from "../../support/personas";
import { say } from "../../support/teach";

const WALLED = [
  "/home",
  "/learn",
  "/model-town-board/play?level=first-drive",
  "/model-town-board/levels",
  "/road-signs/pelican",
  "/road-signs/3d",
  "/leaderboard",
  "/pass",
  "/account/settings",
  "/account/schools",
  "/school",
  "/console",
];

const OPEN = [
  "/",
  "/model-town-board",
  "/model-town-board/rules",
  "/road-signs",
  "/road-signs/stop",
  "/guides",
  "/ntsa-test",
  "/blogs",
  "/privacy",
  "/terms",
];

test("a visitor is sent to sign in from every product page, and back after", async ({
  page,
}) => {
  await say(
    page,
    "Visitor",
    "Walks into the game, the trainers, the leaderboards, the pass, the dashboards: each asks them to sign in",
  );
  for (const path of WALLED) {
    await page.goto(path);
    await expect(page, path).toHaveURL(
      `/sign-in?next=${encodeURIComponent(path)}`,
    );
  }
  await say(page, "Learner", "Signs in from the game's door: back at the game");
  await page.goto("/model-town-board/play?level=drive-left");
  await signInWithPassword(page, "esther@learner.test");
  await expect(page).toHaveURL(/\/model-town-board\/play\?level=drive-left/);
  await say(page, "Learner", "A free learner: level 15 needs a pass");
  await expect(
    page.getByRole("heading", { name: "Level 15 needs a pass" }),
  ).toBeVisible();
});

test("the public pages open signed out", async ({ page }) => {
  await say(
    page,
    "Visitor",
    "Reads the guides, the signs and the blog: no account asked",
  );
  for (const path of OPEN) {
    await page.goto(path);
    // A built app serves a prerendered page as a folder (`/page/`, CI's
    // `npm run start`); the dev server answers without the slash.
    await expect(page, path).toHaveURL(
      new RegExp(`${path.replace(/[?]/g, "\\?")}/?$`),
    );
    await expect(page.getByRole("main").first()).toBeVisible();
  }
});

test("a school that is not ready is not public", async ({ db }) => {
  // Heltz in the demo is active but has no profile yet, Upendo is being set up.
  const { data } = await db.rpc("board_schools");
  await say(
    null,
    "DriveRush staff",
    "A school without a profile, or still being set up, is not public",
  );
  const names = ((data ?? []) as { slug: string }[]).map((s) => s.slug);
  expect(names).not.toContain("upendo-driving-school");
});

test("staff are sent to the console; a learner is not staff", async ({
  as,
}) => {
  const heltz = await schoolId("heltz");
  const staff = await as("admin@driverush.test");
  await say(
    staff,
    "DriveRush staff",
    "Opens a school's own dashboard: sent to the console instead",
  );
  await staff.goto(`/school/${heltz}`);
  await expect(
    staff.getByRole("heading", { name: "This is the school's own dashboard" }),
  ).toBeVisible();
  const learner = await as("esther@learner.test");
  await say(learner, "Learner", "Opens the console: staff only");
  await learner.goto("/console");
  await expect(
    learner.getByRole("heading", { name: "Staff only" }),
  ).toBeVisible();
});
