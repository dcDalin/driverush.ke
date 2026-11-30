/**
 * A school pass ending (owner, 2026-11-30): its progress stays, read-only;
 * the learner is offered to renew it or go back to their own progress, and
 * the school sees the pass ended, still listed.
 */
import { freshEmail, signUp } from "../../support/flows";
import { expect, schoolId, test } from "../../support/personas";
import { addStudent, payOnPaystack } from "../../support/school-flows";

test("an ended school pass is view only, with renew and own progress", async ({
  as,
  browser,
  baseURL,
  db,
}) => {
  const heltz = await schoolId("heltz");
  const base = `/school/${heltz}`;
  const owner = await as("owner@heltz.test");
  const email = freshEmail("pass-ends");
  await addStudent(owner, base, email, "Nairobi CBD");

  const learner = await (await browser.newContext({ baseURL })).newPage();
  await learner.goto("/account/schools");
  await signUp(learner, email);
  await learner.goto("/account/schools");
  await learner.getByRole("link", { name: "Join" }).click();
  await learner.getByRole("button", { name: "Pay KES 700" }).click();
  await payOnPaystack(learner);

  // Time passes: the pass ran out yesterday (the one step done by hand).
  const { data: user } = await db
    .from("profiles")
    .select("id")
    .eq("email", email)
    .single();
  await db
    .from("learner_subscriptions")
    .update({
      starts_at: new Date(Date.now() - 61 * 864e5).toISOString(),
      ends_at: new Date(Date.now() - 864e5).toISOString(),
    })
    .eq("user_id", user!.id);

  await learner.goto("/model-town-board/play?level=watch-first-exit");
  await expect(
    learner.getByRole("heading", {
      name: "Your Heltz Driving Academy pass has ended",
    }),
  ).toBeVisible();
  await expect(learner.getByRole("link", { name: /Renew it/ })).toBeVisible();
  await expect(
    learner.getByRole("button", { name: "Use my own progress" }),
  ).toBeVisible();

  await owner.goto(`${base}/students?sstatus=ended`);
  await expect(
    owner
      .getByRole("listitem")
      .filter({ hasText: email })
      .getByText(/Pass ended/),
  ).toBeVisible();
});
