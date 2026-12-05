/**
 * Theory, past one lesson (owner, 2026-12-01: chapters 1 to 3 and each
 * chapter's first lesson are free; the rest opens with a pass):
 *
 *   - a free learner opens chapter 4's first lesson, but its second lesson
 *     and its road test show the wall; chapter 1's road test is free. A
 *     learner with a pass meets no wall;
 *   - a learner takes chapter 1's road test (80% right first time to pass);
 *     what they missed waits in Mistakes, and a Mistakes session puts it
 *     right.
 *
 * Playing a lesson, revising and redoing it are in
 * `theory-revise-redo.spec.ts`; the scene's watch-first gate in
 * `watch-first.spec.ts`.
 */
import { newLearner, open } from "../../support/flows";
import { playLesson } from "../../support/lesson-flows";
import { expect, test, theoryOn } from "../../support/personas";
import { say } from "../../support/teach";

const CH4 = "/theory/what-happens-next";
const WALL = /needs a pass/;

test.beforeEach(async () => {
  test.skip(!(await theoryOn()), "Theory is off in this build");
});

test("a free learner meets the wall in chapter 4, and a pass opens it", async ({
  as,
  person,
}) => {
  const learner = await person();
  await learner.goto("/guides");
  await newLearner(learner, "theory-free");

  await say(
    learner,
    "Learner",
    "Opens chapter 4's first lesson: every chapter's first lesson is free",
  );
  await open(learner, `${CH4}/read-the-road-ahead`);
  await expect(learner.locator("[data-block]").first()).toBeVisible({
    timeout: 30_000,
  });
  await expect(learner.getByRole("heading", { name: WALL })).toHaveCount(0);

  await say(
    learner,
    "Learner",
    "Its second lesson needs a pass, and says what a pass opens",
  );
  await open(learner, `${CH4}/child-behind-the-matatu`);
  await expect(
    learner.getByRole("heading", {
      name: /What a stopped matatu hides.*needs a pass/,
    }),
  ).toBeVisible();
  await expect(
    learner.getByRole("link", { name: "Back to the course" }),
  ).toBeVisible();

  await say(
    learner,
    "Learner",
    "Chapter 4's road test needs a pass too; chapter 1's is free",
  );
  await open(learner, `${CH4}/road-test`);
  await expect(learner.getByRole("heading", { name: WALL })).toBeVisible();
  await open(learner, "/theory/reading-the-road/road-test");
  await expect(learner.getByText("Road test").first()).toBeVisible();
  await expect(learner.getByRole("heading", { name: WALL })).toHaveCount(0);

  const withPass = await as("dan@learner.test");
  await say(withPass, "Learner", "A learner with a pass opens the same lesson");
  await open(withPass, `${CH4}/child-behind-the-matatu`);
  await expect(withPass.locator("[data-block]").first()).toBeVisible({
    timeout: 30_000,
  });
  await expect(withPass.getByRole("heading", { name: WALL })).toHaveCount(0);
});

test("a learner takes chapter 1's road test; misses wait in Mistakes and are put right", async ({
  person,
}) => {
  // Ten questions, each answered on screen, then the misses again.
  test.setTimeout(300_000);
  const learner = await person();
  await learner.goto("/guides");
  await newLearner(learner, "road-test");

  await say(
    learner,
    "Learner",
    "Before any mistakes, Mistakes has nothing to put right",
  );
  await open(learner, "/theory/mistakes");
  await expect(learner.getByText(/Nothing to put right/)).toBeVisible();

  await say(
    learner,
    "Learner",
    "Takes chapter 1's road test, answering each question as it comes",
  );
  await open(learner, "/theory/reading-the-road/road-test");
  // The cover says the rules: 10 questions, 8 right first time, one go each.
  await expect(learner.getByText(/8 right first time to pass/)).toBeVisible();
  await learner.getByRole("button", { name: "Start the road test" }).click();
  await playLesson(learner, {
    until: /Passed: \d+ of \d+|\d+ of \d+: not yet/,
    steps: 400,
  });
  const failed = await learner.getByText(/: not yet/).isVisible();
  await say(
    learner,
    "Learner",
    failed
      ? "Not yet: the score, what is needed, and the misses kept in Mistakes"
      : "Passed: the chapter's plate",
  );
  if (!failed) {
    await expect(learner.getByText(/chapter 1 plate/)).toBeVisible();
    return;
  }
  await expect(learner.getByText(/right first time/)).toBeVisible();
  await expect(learner.getByText(/in Mistakes/)).toBeVisible();
  await expect(learner.getByText("What you missed")).toBeVisible();

  await say(learner, "Learner", "Opens Mistakes and works through them");
  await open(learner, "/theory/mistakes");
  await expect(learner.getByText(/Nothing to put right/)).toHaveCount(0);
  await expect(learner.getByText("Put them right").first()).toBeVisible();
  await playLesson(learner, { until: /Mistakes done/, steps: 300 });
});
