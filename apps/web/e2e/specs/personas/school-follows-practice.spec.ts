/**
 * A school follows its students' practice (owner, 2026-11-30). A student
 * joins by paying, practises road signs, and the owner's open Students page
 * shows it by itself; the owner opens the student, downloads the class as a
 * CSV and reads "Your class this week". DriveRush staff find the same
 * learner in the console, with each of their passes, and read Insights.
 */
import { readFile } from "node:fs/promises";

import { freshEmail, signUp } from "../../support/flows";
import { expect, schoolId, test } from "../../support/personas";
import { addStudent, payOnPaystack } from "../../support/school-flows";
import { say } from "../../support/teach";

test("a school sees a student's practice, live, and staff see every learner", async ({
  as,
  person,
}) => {
  test.setTimeout(240_000);
  const heltz = await schoolId("heltz");
  const base = `/school/${heltz}`;
  const owner = await as("owner@heltz.test");
  const email = freshEmail("practises");
  // Every account has a name since /welcome (owner, 2026-12-04): the roster
  // and the console show it, so the row is found by it.
  const name = `Practises ${email.slice(14, 22)}`;

  await say(owner, "Owner", "Adds a student by email at Nairobi CBD");
  await addStudent(owner, base, email, "Nairobi CBD");

  const learner = await person();
  await learner.goto("/account/schools");
  await say(learner, "Learner", "Signs up and pays the school's price to join");
  await signUp(learner, email, undefined, { name });
  await learner.goto("/account/schools");
  await learner.getByRole("link", { name: "Join" }).click();
  await learner.getByRole("button", { name: "Pay KES 700" }).click();
  await payOnPaystack(learner);

  await say(
    owner,
    "Owner",
    "Opens Students: the Progress tab lists who has joined and how they practise",
  );
  await owner.goto(`${base}/students`);
  // Typed before the page has hydrated, a search is lost: type it again.
  await expect(async () => {
    await owner.getByLabel("Search students").fill(email);
    await expect(owner).toHaveURL(/q=/, { timeout: 3_000 });
  }).toPass();
  const row = owner.getByRole("link").filter({ hasText: name });
  await expect(row).toBeVisible();
  await expect(row).toContainText("not practised yet");

  await say(
    learner,
    "Learner",
    "Practises road signs in the Pelican trainer: knows two",
  );
  await learner.goto("/road-signs/pelican");
  await learner.getByRole("button", { name: /^Start \d+ signs$/ }).click();
  const sign = learner.getByRole("heading", { level: 2 }).last();
  for (let i = 0; i < 2; i += 1) {
    const knew = learner.getByRole("button", { name: "Knew it" });
    await expect(knew).toBeVisible();
    const before = await sign.textContent();
    await knew.click();
    await expect(sign).not.toHaveText(before ?? "");
  }
  // Sent when the phone next sends (30 s after practice, or back online).
  await learner.evaluate(() => window.dispatchEvent(new Event("online")));

  await say(
    owner,
    "Owner",
    "Sees the practice arrive on the open page, without reloading",
  );
  await expect(row).toContainText("practised today", { timeout: 75_000 });

  await say(
    owner,
    "Owner",
    "Opens the student: practice, the course unit by unit, signs, mistakes",
  );
  await row.click();
  await expect(owner.getByRole("heading", { name })).toBeVisible();
  await expect(owner.getByText("Last practised")).toBeVisible();
  await expect(owner.getByText("today").first()).toBeVisible();
  await expect(
    owner.getByRole("heading", { name: "The board course" }),
  ).toBeVisible();
  await expect(
    owner.getByRole("heading", { name: "Road signs" }),
  ).toBeVisible();

  await say(owner, "Owner", "Goes back and downloads the class as a CSV");
  await owner.getByRole("link", { name: "All students" }).click();
  const download = owner.waitForEvent("download");
  await owner.getByRole("link", { name: "Download CSV" }).click();
  const file = await (await download).path();
  const csv = await readFile(file, "utf8");
  expect(csv).toContain("Name,Email,Branch");
  expect(csv).toContain(email);

  await say(
    owner,
    "Owner",
    "Reads Your class this week on the overview: who practised, who needs help",
  );
  await owner.goto(base);
  await expect(
    owner.getByRole("heading", { name: "Your class this week" }),
  ).toBeVisible();
  await expect(owner.getByText("Average readiness")).toBeVisible();

  const staff = await as("admin@driverush.test");
  await say(
    staff,
    "DriveRush staff",
    "Finds the learner in the console's Learners, with or without a school",
  );
  await staff.goto("/console/learners");
  // The search settles first (it is in the address), then the row opens.
  // Typed before the page has hydrated, a search is lost: type it again.
  await expect(async () => {
    await staff.getByLabel("Search learners").fill(email);
    await expect(staff).toHaveURL(/q=/, { timeout: 3_000 });
  }).toPass();
  await expect(staff.getByText("1 learner", { exact: true })).toBeVisible();
  await staff.getByRole("link").filter({ hasText: name }).click();
  await expect(staff).toHaveURL(/\/console\/learners\/[0-9a-f-]{36}/);
  await say(
    staff,
    "DriveRush staff",
    "Sees each of their passes: their own progress and the school's",
  );
  await expect(staff.getByRole("tab", { name: "Own progress" })).toBeVisible();
  await expect(
    staff.getByRole("tab", { name: /Heltz Driving Academy/ }),
  ).toBeVisible();
  await expect(staff.getByRole("heading", { name: "Payments" })).toBeVisible();

  await say(
    staff,
    "DriveRush staff",
    "Reads Insights: activity, growth, the course funnel, schools",
  );
  await staff.goto("/console/insights");
  await expect(staff.getByRole("heading", { name: "Activity" })).toBeVisible();
  await expect(
    staff.getByRole("heading", { name: "The course funnel" }),
  ).toBeVisible();
  await expect(
    staff.getByRole("heading", { name: "School by school" }),
  ).toBeVisible();
});
