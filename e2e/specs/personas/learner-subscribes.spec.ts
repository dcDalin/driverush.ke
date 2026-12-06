/**
 * Subscribing, the ways not walked elsewhere (owner, 2026-11-30: a learner
 * joins a school only by paying its pass):
 *
 *   - a learner types their school's code on /pass (a wrong one first), pays
 *     its price and is with the school; the owner sees them on the roster as
 *     "Joined by themselves";
 *   - joining a school with several branches by themselves, the branch is
 *     optional and searched by name or town (owner, 2026-12-05): one learner
 *     picks theirs and the owner sees it was their pick; another leaves it,
 *     starts at the school's first branch, and a branch admin is told and
 *     moves them;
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

/**
 * "Find my school" on /pass: searches by name and picks the school. The
 * search sits under "I go to a driving school" (owner, 2026-12-06: closed
 * until asked, open when a code is in the address), and its dropdown opens
 * once the page has hydrated: click until it does.
 */
async function findSchool(page: Page, query: string, name: RegExp) {
  const search = page.getByPlaceholder("School name or code, like HELTZ");
  const picker = page.getByRole("combobox", { name: "Your driving school" });
  await expect(async () => {
    if (!(await picker.isVisible()))
      await page
        .getByRole("button", { name: /I go to a driving school/ })
        .click();
    await picker.click();
    await expect(search).toBeVisible({ timeout: 1000 });
  }).toPass();
  await search.fill(query);
  await page.getByRole("option", { name }).click();
}

/** The learner's link with a school, as the database has it. */
async function linkOf(db: ReturnType<typeof serviceDb>, email: string) {
  const { data } = await db
    .from("school_student_links")
    .select("id, status, source, branch_choice, branch:school_branches(name)")
    .eq("email", email)
    .single();
  return data;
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

test("a learner finds a school by searching, pays the self-enrolment fee, and the school enrols them as its own", async ({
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
    "Opens a code that is not a school's: nothing takes payments by it",
  );
  await open(learner, "/pass?code=NOSUCHSCHOOL");
  await expect(
    learner.getByText(/No school takes payments with that code/),
  ).toBeVisible();

  await say(
    learner,
    "Learner",
    "Searches for Top Gear by name and picks it from the list",
  );
  await findSchool(learner, "top g", /Top Gear Driving School/);
  await expect(learner).toHaveURL(/[?&]code=TOPGEAR/);
  await expect(
    learner.getByText("Through Top Gear Driving School", { exact: true }),
  ).toBeVisible();

  await say(
    learner,
    "Learner",
    "Top Gear didn't bring them: its KES 600 and a KES 200 self-enrolment fee",
  );
  await expect(learner.getByText("Self-enrolment fee")).toBeVisible();
  await expect(learner.getByText("What your school sees")).toBeVisible();
  // The branch is optional: they leave it (the next journeys pick one).
  await learner.getByRole("button", { name: "Pay KES 800" }).click();
  await payOnPaystack(learner);

  await say(learner, "Learner", "Is with Top Gear now: its pass runs");
  await open(learner, "/account/schools");
  await expect(learner.getByText(/With Top Gear Driving School/)).toBeVisible();
  const { data: link } = await db
    .from("school_student_links")
    .select("id, status, source")
    .eq("email", email)
    .single();
  expect(link).toMatchObject({ status: "active", source: "school_code" });

  const owner = await as("owner@topgear.test");
  await say(
    owner,
    "Owner",
    "Finds the new student on the roster: joined by themselves",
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

  await say(
    owner,
    "Owner",
    "Enrols them as the school's own: no more self-enrolment fee for them",
  );
  await owner.goto(`/school/${topgear}/students/${link?.id ?? ""}`);
  await expect(owner.getByText("They joined by themselves")).toBeVisible();
  await owner.getByRole("link", { name: "Enrol as your student" }).click();
  await owner.getByRole("button", { name: "Enrol as my student" }).click();
  await expect(owner.getByText(/Enrolled as your student/)).toBeVisible();

  // One pass at a time on a track (owner, 2026-12-06): the renewal shows
  // once this month ends. Time passes: it ran out yesterday.
  await say(learner, "Time", "A month goes by: the pass ran out yesterday");
  const { data: me } = await db
    .from("profiles")
    .select("id")
    .eq("email", email)
    .single();
  await db
    .from("learner_subscriptions")
    .update({
      starts_at: new Date(Date.now() - 31 * 864e5).toISOString(),
      ends_at: new Date(Date.now() - 864e5).toISOString(),
    })
    .eq("user_id", me!.id);

  await say(
    learner,
    "Learner",
    "Renews Top Gear at its own price now: KES 600, no fee",
  );
  await open(learner, "/pass");
  await expect(
    learner.getByRole("button", { name: "Pay KES 600" }),
  ).toBeVisible();
  await expect(learner.getByText("Self-enrolment fee")).toHaveCount(0);
});

test("joining a school with several branches, a learner searches for theirs by town, and the owner sees it was their pick", async ({
  as,
  person,
  db,
}) => {
  const learner = await person();
  await learner.goto("/guides");
  const email = await newLearner(learner, "picks-branch");

  await say(learner, "Learner", "Finds Heltz, which has two branches");
  await open(learner, "/pass");
  await findSchool(learner, "heltz", /Heltz Driving Academy/);
  await expect(learner).toHaveURL(/[?&]code=HELTZ/);
  await expect(
    learner.getByText("Through Heltz Driving Academy", { exact: true }),
  ).toBeVisible();

  await say(
    learner,
    "Learner",
    "The branch is optional; searches it by town and picks Westlands",
  );
  const branch = learner.getByRole("combobox", {
    name: "Your branch (optional)",
  });
  await expect(branch).toContainText("Not sure yet");
  await branch.click();
  const branchSearch = learner.getByPlaceholder("Branch or town");
  await branchSearch.fill("nowhere");
  await expect(
    learner.getByText("No branch by that name or town."),
  ).toBeVisible();
  // Both are in Nairobi: the town finds them both, the name one.
  await branchSearch.fill("nairobi");
  await expect(
    learner.getByRole("option", { name: /Westlands/ }),
  ).toBeVisible();
  await expect(
    learner.getByRole("option", { name: /Nairobi CBD/ }),
  ).toBeVisible();
  await branchSearch.fill("westl");
  await expect(
    learner.getByRole("option", { name: /Nairobi CBD/ }),
  ).toHaveCount(0);
  await learner.getByRole("option", { name: /Westlands/ }).click();
  await expect(branch).toContainText("Westlands");

  await say(learner, "Learner", "Pays Heltz's KES 700 and the KES 200 fee");
  await learner.getByRole("button", { name: "Pay KES 900" }).click();
  await payOnPaystack(learner);
  await open(learner, "/account/schools");
  await expect(learner.getByText(/With Heltz Driving Academy/)).toBeVisible();
  const link = await linkOf(db, email);
  expect(link).toMatchObject({
    status: "active",
    source: "school_code",
    branch_choice: "picked",
    branch: { name: "Westlands" },
  });

  const owner = await as("owner@heltz.test");
  await say(
    owner,
    "Owner",
    "Sees they joined by themselves at Westlands, their own pick",
  );
  const heltz = await schoolId("heltz");
  await owner.goto(`/school/${heltz}/students/${link?.id ?? ""}`);
  await expect(owner.getByText("They joined by themselves")).toBeVisible();
  await expect(owner.getByText(/Westlands \(their pick\)/)).toBeVisible();
  await expect(owner.getByText("They did not pick a branch")).toHaveCount(0);
});

test("a learner who leaves the branch starts at the school's first; a branch admin is told and moves them", async ({
  as,
  person,
  db,
}) => {
  const learner = await person();
  await learner.goto("/guides");
  const email = await newLearner(learner, "no-branch");

  await say(
    learner,
    "Learner",
    "Finds Heltz and pays without picking a branch: not sure yet",
  );
  await open(learner, "/pass");
  await findSchool(learner, "heltz", /Heltz Driving Academy/);
  await expect(
    learner.getByRole("combobox", { name: "Your branch (optional)" }),
  ).toContainText("Not sure yet");
  await learner.getByRole("button", { name: "Pay KES 900" }).click();
  await payOnPaystack(learner);
  await open(learner, "/account/schools");
  await expect(learner.getByText(/With Heltz Driving Academy/)).toBeVisible();

  // The school's first open branch: both were opened together, so by name.
  const link = await linkOf(db, email);
  expect(link).toMatchObject({
    status: "active",
    source: "school_code",
    branch_choice: "assigned",
    branch: { name: "Nairobi CBD" },
  });
  const { data: told } = await db
    .from("notifications")
    .select("params")
    .eq("kind", "learner_self_joined")
    .eq("student_link_id", link?.id ?? "");
  expect(told?.length).toBeGreaterThan(0);
  expect(
    told?.every((n) => (n.params as { assigned?: boolean }).assigned),
  ).toBe(true);

  const admin = await as("cbd.admin@heltz.test");
  await say(
    admin,
    "Branch admin",
    "Finds them on the roster: joined by themselves, branch not picked",
  );
  const heltz = await schoolId("heltz");
  await admin.goto(
    `/school/${heltz}/students?show=self_joined&q=${encodeURIComponent(email)}`,
  );
  await expect(admin.getByText("1 student", { exact: true })).toBeVisible();
  const row = admin.getByRole("link", { name: /^E2E Learner/ });
  await expect(row.getByText("Joined by themselves")).toBeVisible();
  await expect(row.getByText("Branch not picked")).toBeVisible();

  await say(
    admin,
    "Branch admin",
    "Opens them: they did not pick, so they start at Nairobi CBD",
  );
  await row.click();
  await expect(admin.getByText("They did not pick a branch")).toBeVisible();
  await expect(admin.getByText(/Nairobi CBD \(not their pick\)/)).toBeVisible();

  await say(
    admin,
    "Branch admin",
    "They train at Westlands: searches the branch and moves them",
  );
  await admin.getByRole("link", { name: "Move branch" }).first().click();
  const move = admin.getByRole("dialog");
  await expect(
    move.getByText(/did not pick a branch when they paid/),
  ).toBeVisible();
  await move.getByRole("combobox").click();
  await admin.getByPlaceholder("Branch or town").fill("west");
  await admin.getByRole("option", { name: /Westlands/ }).click();
  await move.getByRole("button", { name: "Move" }).click();
  await expect(admin.getByText("Moved.")).toBeVisible();

  await say(
    admin,
    "Branch admin",
    'The school placed them now: no more "not picked"',
  );
  await admin.goto(`/school/${heltz}/students/${link?.id ?? ""}`);
  await expect(admin.getByText("They joined by themselves")).toBeVisible();
  await expect(admin.getByText("They did not pick a branch")).toHaveCount(0);
  await expect(admin.getByText(/not their pick/)).toHaveCount(0);
  expect(await linkOf(db, email)).toMatchObject({
    branch_choice: null,
    branch: { name: "Westlands" },
  });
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
