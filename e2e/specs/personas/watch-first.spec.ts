/**
 * Watch first, then answer (`docs/lessons.md`): a prediction's answers are
 * blurred and out of reach, with the reason said, until its street scene
 * has played to its freeze. The learner taps Watch, the scene plays and
 * holds, and only then can they pick what happens next and lock it in.
 */
import { newLearner, open } from "../../support/flows";
import { expect, test, theoryOn } from "../../support/personas";
import { say } from "../../support/teach";

const LESSON = "/theory/what-happens-next/read-the-road-ahead";
const ANSWER = "A child runs out after it";

test("a prediction's answers wait until the scene has played to its freeze", async ({
  person,
}) => {
  test.skip(!(await theoryOn()), "Theory is off in this build");
  const learner = await person();
  // Nobody practises signed out (owner, 2026-12-04).
  await learner.goto("/guides");
  await newLearner(learner, "watch-first");
  await say(
    learner,
    "Learner",
    "Opens a lesson that starts with a guess: a ball rolls out between parked cars",
  );
  await open(learner, LESSON);
  await expect(
    learner.getByRole("heading", { name: "What happens next?" }),
  ).toBeVisible();

  await say(
    learner,
    "Learner",
    "The answers wait, blurred: Watch the scene first",
  );
  await expect(
    learner.getByRole("status").filter({ hasText: "Watch the scene first" }),
  ).toBeVisible();
  // Out of reach: not in the page's buttons, and nothing to lock in.
  await expect(learner.getByRole("button", { name: ANSWER })).toHaveCount(0);
  await expect(
    learner.getByRole("button", { name: "Lock it in" }),
  ).toBeDisabled();

  await say(
    learner,
    "Learner",
    "Taps Watch: the scene plays to the moment of the question and holds",
  );
  await learner.getByRole("button", { name: "Watch", exact: true }).click();
  const answer = learner.getByRole("button", { name: ANSWER });
  await expect(answer).toBeVisible();
  await expect(
    learner.getByRole("status").filter({ hasText: "Watch the scene first" }),
  ).toHaveCount(0);

  await say(learner, "Learner", "Now picks what happens next, and locks it in");
  await answer.click();
  const lock = learner.getByRole("button", { name: "Lock it in" });
  await expect(lock).toBeEnabled();
  await lock.click();
  await expect(lock).toHaveCount(0);
});
