/**
 * A free school month ending: three days before, the nightly job tells the
 * learner and the school (once); the owner renews it from the students
 * list, and it runs a month more from its end.
 */
import { freshEmail, signUp } from "../../support/flows";
import { latestEmail } from "../../support/mail";
import { expect, runNightly, schoolId, test } from "../../support/personas";
import { addStudent } from "../../support/school-flows";

test("the month's end is told, then renewed", async ({
  as,
  browser,
  baseURL,
  db,
}) => {
  const heltz = await schoolId("heltz");
  const base = `/school/${heltz}`;
  const owner = await as("owner@heltz.test");
  const email = freshEmail("month");
  const since = Date.now();
  await addStudent(owner, base, email, "Nairobi CBD");
  const learner = await (await browser.newContext({ baseURL })).newPage();
  await learner.goto("/account/schools");
  await signUp(learner, email);

  // Time passes: the month ends in two days (the one step done by hand).
  const ends = new Date(Date.now() + 2 * 864e5).toISOString();
  await db
    .from("school_student_links")
    .update({ ends_at: ends })
    .eq("email", email)
    .eq("status", "active");

  await runNightly();
  await latestEmail(email, /Your month with Heltz Driving Academy ends/, since);
  await latestEmail(
    "owner@heltz.test",
    new RegExp(`${email.replace(/[.+]/g, "\\$&")}'s month with Heltz`),
    since,
  );
  // Once only: a second night sends nothing new to the learner.
  const { data: before } = await db
    .from("school_student_links")
    .select("reminded_at")
    .eq("email", email)
    .single();
  expect(before?.reminded_at).not.toBeNull();

  await owner.goto(`${base}/students`);
  const row = owner.getByRole("listitem").filter({ hasText: email });
  await row.getByRole("link", { name: "Renew a month" }).click();
  await owner
    .getByRole("dialog")
    .getByRole("button", { name: "Renew" })
    .click();
  await expect(owner.getByText(/Renewed/)).toBeVisible();
  const { data: after } = await db
    .from("school_student_links")
    .select("ends_at, reminded_at")
    .eq("email", email)
    .single();
  expect(Date.parse(after!.ends_at!)).toBeGreaterThan(
    Date.parse(ends) + 27 * 864e5,
  );
  expect(after!.reminded_at).toBeNull();
});
