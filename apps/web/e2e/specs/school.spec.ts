import { type Page } from "@playwright/test";

import {
  accountButton,
  freshEmail,
  signInWithPassword,
  signOut,
  signUp,
} from "../support/flows";
import { expect, say, test } from "../support/teach";

/** "Add student" from the overview: a modal route over the students list. */
async function addStudent(page: Page, email: string) {
  await page.getByRole("link", { name: "Add student" }).click();
  // It opens over the invites list, where the new invite shows.
  await expect(page).toHaveURL(/\/students\/add\?tab=manage$/);
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Student's email").fill(email);
  await dialog.getByRole("button", { name: "Add student" }).click();
  await expect(page.getByText(/Invite sent/)).toBeVisible();
}

test("the owner adds a student; a branch admin sees every branch, their own the default", async ({
  page,
}) => {
  await page.goto("/guides");
  await signInWithPassword(page, "owner@heltz.test");
  await say(page, "Owner", "Signs in and opens their school dashboard");
  await page.goto("/school");
  await expect(
    page.getByRole("heading", { name: "Heltz Driving Academy" }),
  ).toBeVisible();

  const email = freshEmail("student");
  await addStudent(page, email);
  // The modal closes back to the invites list, which now shows them.
  await expect(page).toHaveURL(/\/students\?tab=manage$/);
  await expect(page.getByText(email)).toBeVisible();
  await signOut(page);

  await signInWithPassword(page, "westlands.admin@heltz.test");
  await say(
    page,
    "Branch admin",
    "Signs in: assigned to Westlands, but runs every branch of Heltz",
  );
  await page.goto("/school");
  // A branch admin reads the team and the branches; the money, the
  // profile and every change to the team stay the owner's.
  const menu = page.getByRole("navigation", { name: "School" });
  await expect(menu.getByRole("link", { name: "Team" })).toBeVisible();
  await expect(menu.getByRole("link", { name: "Branches" })).toBeVisible();
  await expect(menu.getByRole("link", { name: "Money" })).toHaveCount(0);
  await expect(menu.getByRole("link", { name: "Profile" })).toHaveCount(0);
  await menu.getByRole("link", { name: "Students" }).click();
  await page.getByRole("tab", { name: "Invites and passes" }).click();
  await say(
    page,
    "Branch admin",
    "Sees the owner's new student and every branch's students, not only Westlands'",
  );
  await expect(page.getByText(email)).toBeVisible();
  await expect(page.getByText("brian@learner.test")).toBeVisible();

  await say(page, "Branch admin", "Adding a student starts on their branch");
  await page.getByRole("link", { name: "Add student" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Branch")).toContainText("Westlands");
  await dialog.getByRole("link", { name: "Cancel" }).click();

  await say(page, "Branch admin", "Reads the team, with nothing to change");
  await menu.getByRole("link", { name: "Team" }).click();
  await expect(
    page.getByRole("heading", { name: "Team", exact: true, level: 1 }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Add admin" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Remove" })).toHaveCount(0);
});

test("a learner added by a school is invited to join by paying, never joined by signing up", async ({
  page,
}) => {
  const email = freshEmail("joiner");
  await page.goto("/guides");
  await signInWithPassword(page, "owner@heltz.test");
  await page.goto("/school");
  await addStudent(page, email);
  await signOut(page);

  await signUp(page, email);
  await say(
    page,
    "Learner",
    "Signs up with the email the school added: invited to join by paying, not joined",
  );
  await accountButton(page, "Your account").click();
  await expect(
    page.getByText(/Heltz Driving Academy.*added you/),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Join" })).toHaveAttribute(
    "href",
    /\/pass\?invite=/,
  );
  // Paying is joining; the persona suite pays on (fake) Paystack.
});

test("an owner reaches their school from the account menu, finds a student and sees who paid", async ({
  page,
}) => {
  await page.goto("/guides");
  await signInWithPassword(page, "owner@heltz.test");
  await accountButton(page, "Your account").click();
  await page
    .getByRole("navigation", { name: "Your places" })
    .getByRole("link", { name: /Heltz Driving Academy/ })
    .click();
  await expect(
    page.getByRole("heading", { name: "Heltz Driving Academy" }),
  ).toBeVisible();

  // Search, kept in the address.
  await say(
    page,
    "Owner",
    "Opens Students: Progress first, then the invites list, and searches",
  );
  const menu = page.getByRole("navigation", { name: "School" });
  await menu.getByRole("link", { name: "Students" }).click();
  // Progress first: who has joined and how they practise.
  await expect(page.getByRole("tab", { name: "Progress" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await page.getByRole("tab", { name: "Invites and passes" }).click();
  await page.getByLabel("Search by name or email").fill("amina");
  await expect(page).toHaveURL(/sq=amina/);
  await expect(page.getByText("amina@learner.test")).toBeVisible();
  await expect(page.getByText("brian@learner.test")).toHaveCount(0);
  await expect(page.getByText(/Paid until/)).toBeVisible();

  // Each section is its own page: a reload stays on Passes.
  await say(
    page,
    "Owner",
    "Opens Passes: their code and link, and what learners paid",
  );
  await menu.getByRole("link", { name: "Passes" }).click();
  await expect(page).toHaveURL(/\/passes$/);
  await page.reload();
  await expect(
    page.getByText("https://driverush.ke/pass?code=HELTZ"),
  ).toBeVisible();
  await expect(page.getByText(/^Paid to/)).toBeVisible();
  // Earnings stream in after the page: the totals arrive.
  await expect(page.getByText("Last month", { exact: true })).toBeVisible();
});

test("an owner's changes open as modals over their list and close back", async ({
  page,
}) => {
  await page.goto("/guides");
  await signInWithPassword(page, "owner@heltz.test");
  await page.goto("/school");
  const menu = page.getByRole("navigation", { name: "School" });

  // A branch: saved as it is, so the seed stays the same.
  await say(page, "Owner", "Edits a branch in a modal over the list");
  await menu.getByRole("link", { name: "Branches" }).click();
  await page.getByRole("link", { name: "Edit" }).first().click();
  await expect(page).toHaveURL(/\/branches\/[0-9a-f-]{36}\/edit$/);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Save branch" })
    .click();
  await expect(page.getByText("Branch saved.")).toBeVisible();
  await expect(page).toHaveURL(/\/branches$/);

  // An admin's branches, the same way.
  await say(page, "Owner", "Changes an admin's branches, the same way");
  await menu.getByRole("link", { name: "Team" }).click();
  await page.getByRole("link", { name: "Change branches" }).first().click();
  await expect(page).toHaveURL(/\/team\/[0-9a-f-]{36}\/branches$/);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Save branches" })
    .click();
  await expect(page.getByText("Branches saved.")).toBeVisible();
  await expect(page).toHaveURL(/\/team$/);

  // Moving a student asks first; Cancel goes back with the filters kept.
  await say(
    page,
    "Owner",
    "Starts moving a student, then cancels: back with the filters kept",
  );
  await menu.getByRole("link", { name: "Students" }).click();
  await page.getByRole("tab", { name: "Invites and passes" }).click();
  await page.getByLabel("Search by name or email").fill("amina");
  await expect(page).toHaveURL(/sq=amina/);
  await page.getByRole("link", { name: "Move" }).click();
  const move = page.getByRole("dialog");
  await expect(move.getByRole("heading", { name: /^Move / })).toBeVisible();
  await move.getByRole("link", { name: "Cancel" }).click();
  await expect(page).toHaveURL(/\/students\?tab=manage&sq=amina$/);

  // The profile is a summary; its form is a modal.
  await say(page, "Owner", "Opens the profile: a summary, its form a modal");
  await menu.getByRole("link", { name: "Profile" }).click();
  await page.getByRole("link", { name: "Edit profile" }).click();
  await expect(page).toHaveURL(/\/profile\/edit$/);
  await expect(
    page.getByRole("dialog").getByRole("button", { name: "Save profile" }),
  ).toBeVisible();
});
