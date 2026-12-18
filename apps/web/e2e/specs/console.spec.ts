import { LOCAL_STAFF_TOTP_SECRET, totpCode } from "../../test/support/totp";
import {
  DEMO_PASSWORD,
  ready,
  resetPassword,
  signInWithPassword,
} from "../support/flows";
import { expect, say, test } from "../support/teach";

test("DriveRush staff create a school for an owner who has not signed up", async ({
  page,
}) => {
  await page.goto("/guides");
  await signInWithPassword(page, "admin@driverush.test");
  await say(
    page,
    "DriveRush staff",
    "Creates a school in the console for an owner who has no account yet",
  );
  await page.goto("/console/schools");
  const slug = `e2e-${Date.now().toString(36)}`;
  await page.getByRole("link", { name: "New school" }).click();
  await expect(page).toHaveURL(/\/console\/schools\/new$/);
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("School name").fill("E2E Driving School");
  await dialog.getByLabel("Short name (for links)").fill(slug);
  await dialog.getByLabel("Owner's email (optional)").fill(`${slug}@e2e.test`);
  await dialog.getByRole("button", { name: "Create school" }).click();
  // Straight to the school's page: live, its owner invited.
  await expect(
    page.getByRole("heading", { name: "E2E Driving School" }),
  ).toBeVisible();
  await expect(
    page.getByRole("main").getByText(`Invited ${slug}@e2e.test`),
  ).toBeVisible();
  // And the list finds it by search.
  await page.getByRole("link", { name: "All schools" }).click();
  await expect(page).toHaveURL(/\/console\/schools$/);
  await page.getByLabel("Search schools").fill(slug);
  await expect(
    page.getByRole("link", { name: /E2E Driving School/ }),
  ).toBeVisible();
});

test("staff set a school up first, then hand it over", async ({ page }) => {
  await page.goto("/guides");
  await signInWithPassword(page, "admin@driverush.test");
  await say(
    page,
    "DriveRush staff",
    "Sets a school up first (profile, branches), then hands it over",
  );
  await page.goto("/console/schools");
  const slug = `e2e-setup-${Date.now().toString(36)}`;
  await page.getByRole("link", { name: "New school" }).click();
  await expect(page).toHaveURL(/\/console\/schools\/new$/);
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("School name").fill("E2E Set Up School");
  await dialog.getByLabel("Short name (for links)").fill(slug);
  await dialog.getByRole("button", { name: "Create school" }).click();
  await expect(
    page.getByRole("heading", { name: "E2E Set Up School" }),
  ).toBeVisible();
  await expect(
    page.getByRole("main").getByText("Setting up").first(),
  ).toBeVisible();
  // Handing over is a modal over the school's Set-up tab.
  // (The header's button and the checklist's Owner step both open it.)
  await page
    .getByRole("link", { name: "Hand over", exact: true })
    .first()
    .click();
  await expect(page).toHaveURL(/\/hand-over$/);
  const handOver = page.getByRole("dialog", { name: /Hand over/ });
  await handOver.getByLabel("Owner's email").fill(`${slug}@e2e.test`);
  await handOver.getByRole("button", { name: "Hand over and go live" }).click();
  await expect(page.getByText(/Handed over/)).toBeVisible();
  await expect(
    page.getByRole("main").getByText(`Invited ${slug}@e2e.test`),
  ).toBeVisible();
  await expect(
    page.getByRole("main").getByText("Active").first(),
  ).toBeVisible();
});

test("staff who reset their password are signed in with it, and the console opens", async ({
  page,
}) => {
  await page.goto("/guides");
  await resetPassword(page, "admin@driverush.test");
  await say(
    page,
    "DriveRush staff",
    "Sets a new password with an emailed code: signed in with the password itself (owner, 2026-12-04), then their authenticator code, so the console opens",
  );
  await page.goto("/console");
  await expect(
    page.getByRole("heading", { name: "Sign in again" }),
  ).toHaveCount(0);
  await expect(page).toHaveURL(/\/console$/);
});

test("staff give their authenticator code before the console opens", async ({
  page,
}) => {
  await page.goto("/guides");
  await page.goto("/sign-in?next=%2Fconsole");
  await ready(page);
  await page.getByLabel("Email").fill("su@driverush.test");
  await page.getByLabel("Password", { exact: true }).fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await say(
    page,
    "DriveRush su",
    "A password alone does not open the console: the code from the authenticator app comes next (owner, 2026-12-06)",
  );
  await expect(page).toHaveURL(/\/sign-in\/two-step\?next=%2Fconsole$/);
  await ready(page);
  await page.getByLabel("Code").fill("000000");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByText(/That code is wrong/)).toBeVisible();

  await page.getByLabel("Code").fill("");
  await page.getByLabel("Code").fill(totpCode(LOCAL_STAFF_TOTP_SECRET));
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page).toHaveURL(/\/console$/);
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
});

test("staff help a school from the console, never from its dashboard", async ({
  page,
}) => {
  await page.goto("/guides");
  await signInWithPassword(page, "admin@driverush.test");
  await say(
    page,
    "DriveRush staff",
    "Helps a school from the console; its own dashboard is not theirs to open",
  );
  await page.goto("/console/schools");
  await page.getByLabel("Search schools").fill("heltz");
  // The search reaches the address a moment later; the school keeps it.
  await expect(page).toHaveURL(/q=heltz/);
  await page.getByRole("link", { name: /Heltz Driving Academy/ }).click();
  const school = page.getByRole("main");
  const tabs = school.getByRole("navigation", { name: "This school" });
  // The guided set-up, and what is left for the school, with no way across.
  await expect(school.getByRole("heading", { name: "Set-up" })).toBeVisible();
  await expect(
    school.getByRole("heading", { name: /Left for the school/ }),
  ).toBeVisible();
  await expect(school.getByRole("link", { name: /dashboard/i })).toHaveCount(0);

  // Students are read only.
  await tabs.getByRole("link", { name: /^Students/ }).click();
  await expect(page).toHaveURL(/\/students\?q=heltz$/);
  await expect(school.getByText("amina@learner.test")).toBeVisible();
  await expect(
    school.getByRole("link", { name: /Release|Move|Add student/ }),
  ).toHaveCount(0);

  // The school's own dashboard turns staff back to the console.
  const id = page.url().match(/schools\/([0-9a-f-]{36})/)![1];
  await page.goto(`/school/${id}`);
  await expect(
    page.getByRole("heading", { name: "This is the school's own dashboard" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Open it in the console" }).click();
  await expect(page).toHaveURL(new RegExp(`/console/schools/${id}$`));
});

test("staff set a school up: its branches by size, its team, its profile", async ({
  page,
}) => {
  await page.goto("/guides");
  await signInWithPassword(page, "admin@driverush.test");
  await say(
    page,
    "DriveRush staff",
    "Sets a school up: branches by size, its team, its profile",
  );
  await page.goto("/console/schools");
  await page.getByLabel("Search schools").fill("academy");
  await expect(page).toHaveURL(/q=academy/);
  await page.getByRole("link", { name: /Kenya Driving Academy/ }).click();
  const school = page.getByRole("main");
  const tabs = school.getByRole("navigation", { name: "This school" });

  // Branches, the busiest first; a count opens its students, filtered.
  await tabs.getByRole("link", { name: /^Branches/ }).click();
  // The count itself, not the pages' "Showing 1–25 of 28 branches" under it.
  await expect(school.getByText("28 branches", { exact: true })).toBeVisible();
  await school.locator('a[href*="istatus=active"]').first().click();
  await expect(page).toHaveURL(
    /students\?q=academy&ibranch=.+&istatus=active$/,
  );
  await expect(
    school.getByRole("cell", { name: /@kda-learners\.test/ }).first(),
  ).toBeVisible();

  // The team: an admin's branches open the owner's own modal, as staff.
  await tabs.getByRole("link", { name: /^Team/ }).click();
  await school.getByRole("link", { name: "Change branches" }).first().click();
  await expect(page).toHaveURL(/\/team\/[0-9a-f-]{36}\/branches\?q=academy$/);
  await expect(
    page.getByRole("dialog", { name: /branches$/ }).getByRole("button", {
      name: "Save branches",
    }),
  ).toBeVisible();
  await page
    .getByRole("dialog", { name: /branches$/ })
    .getByRole("link", { name: "Cancel" })
    .click();
  await expect(page).toHaveURL(/\/team\?q=academy$/);

  // The profile, filled in for the school.
  await tabs.getByRole("link", { name: "Profile" }).click();
  await school.getByRole("link", { name: "Edit profile" }).click();
  await expect(page).toHaveURL(/\/profile\/edit\?q=academy$/);
});
