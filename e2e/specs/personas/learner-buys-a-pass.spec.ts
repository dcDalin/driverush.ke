/**
 * A learner pays (owner, 2026-11-25/30: free to level 16 and one mock test;
 * a 60-day pass opens the rest). From the paywall to DriveRush's own pass
 * and back to the level they wanted; 30 more days on top of a pass; and a
 * school pass that ended, renewed, carrying on with the same progress.
 * Paystack is the local fake (`e2e/support/fake-paystack.ts`).
 */
import { boardLoaded, freshEmail, signUp } from "../../support/flows";
import { expect, schoolId, test } from "../../support/personas";
import { addStudent, payOnPaystack } from "../../support/school-flows";
import { say } from "../../support/teach";

const LOCKED = "/model-town-board/play?level=drive-left";
const WALL = "Level 15 needs a pass";

test("a free learner meets the paywall, buys DriveRush's own pass and goes straight back to the level", async ({
  person,
  db,
}) => {
  const learner = await person();
  const email = freshEmail("buys-own");
  await learner.goto("/model-town-board");
  await say(learner, "Learner", "Makes a free account");
  await signUp(learner, email);

  await say(
    learner,
    "Learner",
    "Opens level 15, past the free levels: the paywall says what a pass opens",
  );
  await learner.goto(LOCKED);
  await boardLoaded(learner);
  await expect(learner.getByRole("heading", { name: WALL })).toBeVisible();
  await learner.getByRole("link", { name: "Get a pass" }).click();
  await expect(learner).toHaveURL(/\/pass\?level=drive-left/);

  await say(
    learner,
    "Learner",
    "Chooses DriveRush's own pass: KES 1,200 for 60 days, paid on Paystack",
  );
  await learner.getByRole("button", { name: "Pay KES 1,200" }).click();
  await payOnPaystack(learner);

  await say(
    learner,
    "Learner",
    "Comes back to the level they wanted: open now, no wall",
  );
  await learner.getByRole("link", { name: /Go to level 15/ }).click();
  await boardLoaded(learner);
  await expect(
    learner.getByText("Turn left").filter({ visible: true }).first(),
  ).toBeVisible();
  await expect(learner.getByRole("heading", { name: WALL })).toHaveCount(0);

  const { data: user } = await db
    .from("profiles")
    .select("id")
    .eq("email", email)
    .single();
  const { data: passes } = await db
    .from("learner_subscriptions")
    .select("status, source")
    .eq("user_id", user!.id);
  expect(passes).toEqual([{ status: "active", source: "payment" }]);
});

test("a learner with a pass adds 30 more days", async ({ person, db }) => {
  const learner = await person();
  const email = freshEmail("more-days");
  await learner.goto("/pass");
  await say(learner, "Learner", "Makes an account and buys their own pass");
  await signUp(learner, email);
  await learner.goto("/pass");
  await learner.getByRole("button", { name: "Pay KES 1,200" }).click();
  await payOnPaystack(learner);

  const { data: user } = await db
    .from("profiles")
    .select("id")
    .eq("email", email)
    .single();
  const ends = async () => {
    const { data } = await db
      .from("learner_subscriptions")
      .select("ends_at")
      .eq("user_id", user!.id)
      .order("ends_at", { ascending: false })
      .limit(1)
      .single();
    return Date.parse(data!.ends_at);
  };
  const before = await ends();

  await say(
    learner,
    "Learner",
    "Their test date moved: adds 30 days for KES 300, after the pass ends",
  );
  await learner.goto("/pass");
  await learner.getByRole("button", { name: /^Add 30 days for KES/ }).click();
  await payOnPaystack(learner);
  await expect
    .poll(async () => Math.round(((await ends()) - before) / 864e5))
    .toBe(30);
});

test("a learner renews an ended school pass and plays on with the same progress", async ({
  as,
  person,
  db,
}) => {
  const heltz = await schoolId("heltz");
  const owner = await as("owner@heltz.test");
  const email = freshEmail("renews");
  await say(owner, "Owner", "Adds a student by email at Nairobi CBD");
  await addStudent(owner, `/school/${heltz}`, email, "Nairobi CBD");

  const learner = await person();
  await learner.goto("/account/schools");
  await say(
    learner,
    "Learner",
    "Signs up, accepts the school's invite and pays its price to join",
  );
  await signUp(learner, email);
  await learner.goto("/account/schools");
  await learner.getByRole("link", { name: "Join" }).click();
  await learner.getByRole("button", { name: "Pay KES 700" }).click();
  await payOnPaystack(learner);

  const { data: user } = await db
    .from("profiles")
    .select("id")
    .eq("email", email)
    .single();
  const { data: track } = await db
    .from("learner_tracks")
    .select("id")
    .eq("user_id", user!.id)
    .eq("school_id", heltz)
    .single();

  await say(learner, "Time", "Sixty days go by: the school pass ends");
  await db
    .from("learner_subscriptions")
    .update({
      starts_at: new Date(Date.now() - 61 * 864e5).toISOString(),
      ends_at: new Date(Date.now() - 864e5).toISOString(),
    })
    .eq("track_id", track!.id);

  await learner.goto(LOCKED);
  await say(
    learner,
    "Learner",
    "The level is view only now; they choose Renew it",
  );
  await expect(
    learner.getByRole("heading", {
      name: "Your Heltz Driving Academy pass has ended",
    }),
  ).toBeVisible();
  await learner.getByRole("link", { name: /Renew it/ }).click();
  await learner.getByRole("button", { name: "Pay KES 700" }).first().click();
  await payOnPaystack(learner);

  await say(
    learner,
    "Learner",
    "Plays on: the same school, the same progress, a new 60 days",
  );
  await learner.goto(LOCKED);
  await boardLoaded(learner);
  await expect(
    learner.getByText("Turn left").filter({ visible: true }).first(),
  ).toBeVisible();
  await expect(
    learner.getByRole("heading", { name: /pass has ended/ }),
  ).toHaveCount(0);
  const { data: tracks } = await db
    .from("learner_tracks")
    .select("id")
    .eq("user_id", user!.id)
    .eq("school_id", heltz);
  // Renewing never makes a second track: the progress is the same one.
  expect(tracks).toEqual([{ id: track!.id }]);
});
