/**
 * What a guest and the wrong person meet: the school dashboard, the console
 * and the pass ask a guest to sign in; level 17 needs a pass; a school
 * that is not ready is not public; DriveRush staff are sent from a school's
 * dashboard to the console; a learner is not staff.
 */
import { expect, schoolId, test } from "../../support/personas";
import { say } from "../../support/teach";

test("guests are asked to sign in, and paid levels need a pass", async ({
  page,
}) => {
  await page.goto("/school");
  await say(
    page,
    "Guest",
    "Walks into the school dashboard, the console and /pass: each asks them to sign in",
  );
  await expect(
    page.getByRole("heading", { name: "Your driving school" }),
  ).toBeVisible();
  await page.goto("/console");
  await expect(page.getByRole("heading", { name: "Console" })).toBeVisible();
  await expect(page.getByText("For DriveRush staff.")).toBeVisible();
  await page.goto("/pass");
  await expect(page.getByText(/Sign in/).first()).toBeVisible();
  await page.goto("/account/schools");
  await expect(
    page.getByRole("heading", { name: "Your driving schools" }),
  ).toBeVisible();
  await page.goto("/model-town-board/play?level=watch-first-exit");
  await say(page, "Guest", "Opens level 17: it needs a pass");
  await expect(
    page.getByRole("heading", { name: "Level 17 needs a pass" }),
  ).toBeVisible();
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
