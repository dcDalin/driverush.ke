/**
 * Subscribing, the ways not walked elsewhere (owner, 2026-11-30: a learner
 * joins a school only by paying its pass):
 *
 *   - a learner types their school's code on /pass (a wrong one first), pays
 *     its price and is with the school; the owner sees them on the roster as
 *     "Joined by themselves";
 *   - a learner cancels on Paystack's page: nothing is taken, no pass, and
 *     "Try again" pays;
 *   - a school releases a learner whose pass still runs, then invites them
 *     back: they rejoin free, with no second payment.
 *
 * The usual ways (an invite, DriveRush's own pass, 30 more days, renewing)
 * are in `learner-joins-and-pays.spec.ts` and `learner-buys-a-pass.spec.ts`.
 */
import type { Page } from "@playwright/test";

import { freshEmail, newLearner, open, signUp } from "../../support/flows";
import { latestEmail, linkIn } from "../../support/mail";
import type { serviceDb } from "../../support/personas";
import { expect, schoolId, test } from "../../support/personas";
import { addStudent, payOnPaystack } from "../../support/school-flows";
import { say } from "../../support/teach";

test.describe.configure({ mode: "serial" });

/** A school with more than one branch asks which is theirs: the first. */
async function pickBranchIfAsked(page: Page) {
  const branch = page.getByLabel("Your branch");
  if ((await branch.count()) === 0) return;
  await branch.click();
  await page.getByRole("option").first().click();
}

/** The learner's payments, newest first, as the database has them. */
async function paymentsOf(db: ReturnType<typeof serviceDb>, email: string) {
  const { data: user } = await db
    .from("profiles")
    .select("id")
    .eq("email", email)
    .single();
  const { data } = await db
    .from("payments")
    .select("status, school_id")
    .eq("payer_user_id", user?.id ?? "")
    .order("created_at", { ascending: false });
  return data ?? [];
}

test("a learner joins a school with its code, and the school sees they came by themselves", async ({
  as,
  person,
  db,
}) => {
  const learner = await person();
  await learner.goto("/guides");
  const email = await newLearner(learner, "by-code");

  await say(
    learner,
    "Learner",
    "Opens the passes and types a code that is not a school's",
  );
  await open(learner, "/pass");
  const code = learner.getByRole("textbox", { name: /Learning at a driving/ });
  await code.fill("NOSUCHSCHOOL");
  await learner.getByRole("button", { name: "Find my school" }).click();
  await expect(
    learner.getByText(/No school takes payments with that code/),
  ).toBeVisible();

  await say(
    learner,
    "Learner",
    "Types Top Gear's code: the school's own price, KES 600",
  );
  await code.fill("topgear");
  await learner.getByRole("button", { name: "Find my school" }).click();
  await expect(learner).toHaveURL(/[?&]code=topgear/i);
  await expect(
    learner.getByText("Through Top Gear Driving School", { exact: true }),
  ).toBeVisible();
  await pickBranchIfAsked(learner);
  await learner.getByRole("button", { name: "Pay KES 600" }).click();
  await payOnPaystack(learner);

  await say(learner, "Learner", "Is with Top Gear now: its pass runs");
  await open(learner, "/account/schools");
  await expect(learner.getByText(/With Top Gear Driving School/)).toBeVisible();
  const { data: link } = await db
    .from("school_student_links")
    .select("status, source")
    .eq("email", email)
    .single();
  expect(link).toEqual({ status: "active", source: "school_code" });

  const owner = await as("owner@topgear.test");
  await say(
    owner,
    "Owner",
    "Finds the new student on the roster: joined by themselves, with the code",
  );
  const topgear = await schoolId("topgear");
  await owner.goto(
    `/school/${topgear}/students?show=self_joined&q=${encodeURIComponent(email)}`,
  );
  // One student, and the roster says how they came.
  await expect(owner.getByText("1 student", { exact: true })).toBeVisible();
  await expect(
    owner.getByRole("link", { name: /^E2E Learner Joined by themselves/ }),
  ).toBeVisible();
});

test("a payment cancelled on Paystack takes nothing, and Try again pays", async ({
  person,
  db,
}) => {
  const learner = await person();
  await learner.goto("/guides");
  const email = await newLearner(learner, "cancels");

  await say(
    learner,
    "Learner",
    "Starts paying for DriveRush's own pass, then cancels on Paystack's page",
  );
  await open(learner, "/pass");
  await learner.getByRole("button", { name: "Pay KES 1,200" }).click();
  await expect(
    learner.getByRole("heading", { name: "Fake Paystack" }),
  ).toBeVisible();
  await learner.getByRole("button", { name: "Cancel" }).click();
  await expect(
    learner.getByRole("heading", { name: /did not go through/ }),
  ).toBeVisible();
  await expect(learner.getByText(/Nothing was taken/)).toBeVisible();

  await say(learner, "Learner", "Level 15 still needs a pass");
  await open(learner, "/model-town-board/play?level=drive-left");
  await expect(
    learner.getByRole("heading", { name: "Level 15 needs a pass" }),
  ).toBeVisible();
  expect((await paymentsOf(db, email)).map((p) => p.status)).not.toContain(
    "succeeded",
  );

  await say(learner, "Learner", "Tries again, and this time pays");
  await learner.goBack();
  await learner.getByRole("link", { name: "Try again" }).click();
  await learner.getByRole("button", { name: "Pay KES 1,200" }).click();
  await payOnPaystack(learner);
  const payments = await paymentsOf(db, email);
  expect(payments.filter((p) => p.status === "succeeded")).toHaveLength(1);
  await open(learner, "/model-town-board/play?level=drive-left");
  await expect(
    learner.getByRole("heading", { name: "Level 15 needs a pass" }),
  ).toHaveCount(0);
});

test("released while their pass runs, a learner is invited back and rejoins free", async ({
  as,
  person,
  db,
}) => {
  const heltz = await schoolId("heltz");
  const base = `/school/${heltz}`;
  const email = freshEmail("rejoins");
  const since = Date.now();

  const owner = await as("owner@heltz.test");
  await say(owner, "Owner", "Adds a student by email");
  await addStudent(owner, base, email, "Nairobi CBD");

  const learner = await person();
  await say(
    learner,
    "Learner",
    "Opens the invite, signs up and pays Heltz's KES 700",
  );
  await learner.goto(linkIn(await latestEmail(email, /added you/, since)));
  await signUp(learner, email);
  await learner.getByRole("button", { name: "Pay KES 700" }).first().click();
  await payOnPaystack(learner);

  await say(
    owner,
    "Owner",
    "Releases them by mistake: their pass keeps running",
  );
  await owner.goto(
    `${base}/students?tab=manage&sq=${encodeURIComponent(email)}`,
  );
  const row = owner.getByRole("listitem").filter({ hasText: email });
  await expect(row.getByText(/Paid until/)).toBeVisible();
  await row.getByRole("link", { name: "Release" }).click();
  await owner
    .getByRole("dialog")
    .getByRole("button", { name: "Release" })
    .click();
  await expect(owner.getByText(/Student released/)).toBeVisible();

  await say(owner, "Owner", "Adds them again: an invite back");
  const again = Date.now();
  await addStudent(owner, base, email, "Nairobi CBD");

  await say(
    learner,
    "Learner",
    "Opens the new invite: their Heltz pass still runs, so rejoining is free",
  );
  await learner.goto(linkIn(await latestEmail(email, /added you/, again)));
  await expect(
    learner.getByRole("heading", {
      name: "Heltz Driving Academy invited you back",
    }),
  ).toBeVisible();
  await learner
    .getByRole("button", { name: "Rejoin Heltz Driving Academy" })
    .click();
  await expect(
    learner.getByText("You are back with your school."),
  ).toBeVisible();

  // One payment only: rejoining took nothing.
  const payments = await paymentsOf(db, email);
  expect(payments.filter((p) => p.status === "succeeded")).toHaveLength(1);
  const { data: links } = await db
    .from("school_student_links")
    .select("status")
    .eq("email", email)
    .eq("school_id", heltz);
  expect(links?.map((l) => l.status)).toContain("active");

  await say(owner, "Owner", "Sees them back among the students who paid");
  await owner.goto(
    `${base}/students?tab=manage&sq=${encodeURIComponent(email)}`,
  );
  await expect(
    owner
      .getByRole("listitem")
      .filter({ hasText: email })
      .getByText(/Paid until/),
  ).toBeVisible();
});
