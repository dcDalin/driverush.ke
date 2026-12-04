/**
 * Revise and redo (owner, 2026-12-03, `docs/lessons.md`): a finished lesson
 * opens on its cover, with the best stars and score and how often it was
 * done, and two ways in. Revise steps through every block with its answer
 * and why, scoring nothing; Redo for a better score is a fresh scored go,
 * and the end card says whether it beat the best. Each go is sent with its
 * own id, so the school sees the goes a lesson took.
 *
 * Amina is a Heltz student (seeded): she finishes "Signs that inform and
 * guide", revises it and redoes it; Heltz's owner sees her goes on the
 * school's Theory page.
 */
import type { Page } from "@playwright/test";

import { open } from "../../support/flows";
import { playLesson } from "../../support/lesson-flows";
import { expect, schoolId, test, theoryOn } from "../../support/personas";
import { say } from "../../support/teach";

const LESSON = "/theory/signs-and-signals/information-signs";
const TITLE = "Signs that inform and guide";

/** A number on the lesson's cover, by its label. */
function stat(page: Page, label: string) {
  return page
    .getByRole("term")
    .filter({ hasText: new RegExp(`^${label}$`) })
    .locator("xpath=following-sibling::dd[1]");
}

/** Sends the phone's practice now, as it does 30 s after practice. */
async function sendPractice(page: Page) {
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
}

test("a learner finishes a lesson, revises it and redoes it; her school sees the goes", async ({
  as,
  db,
}) => {
  test.skip(!(await theoryOn()), "Theory is off in this build");
  test.setTimeout(300_000);
  const learner = await as("amina@learner.test");
  const { data: amina } = await db
    .from("profiles")
    .select("id")
    .eq("email", "amina@learner.test")
    .single();
  const goes = async () => {
    const { data } = await db
      .from("learner_lesson_progress")
      .select("finished_attempts")
      .eq("user_id", amina!.id)
      .eq("level_id", "information-signs");
    return data?.[0]?.finished_attempts ?? 0;
  };
  const before = await goes();

  await say(
    learner,
    "Learner",
    "Amina plays a theory lesson, step by step, to its end",
  );
  await open(learner, LESSON);
  // A lesson she finished before opens on its cover: a fresh go, then.
  const redo = learner.getByRole("button", {
    name: /^Redo for a better score|^Do it again/,
  });
  const firstStep = learner.locator('[data-block][aria-current="step"]');
  await expect(redo.or(firstStep).first()).toBeVisible();
  if (await redo.isVisible()) await redo.click();
  await playLesson(learner, { until: /^Lesson done$/ });
  await expect(learner.getByRole("heading", { name: TITLE })).toBeVisible();
  await expect(stat(learner, "Score")).toHaveText(/^\d+%$/);
  await sendPractice(learner);

  await say(
    learner,
    "Learner",
    "Opens it again: the cover, with her best, the times done, and two ways in",
  );
  await open(learner, LESSON);
  await expect(
    learner.getByRole("button", { name: /^Revise the lesson/ }),
  ).toBeVisible();
  await expect(stat(learner, "Best")).toHaveText(/^\d+%$/);
  const timesBefore = Number(await stat(learner, "Times done").innerText());

  await say(
    learner,
    "Learner",
    "Revises: every step with its answer and why, nothing scored",
  );
  await learner.getByRole("button", { name: /^Revise the lesson/ }).click();
  await expect(learner.getByText(/^Revising: step 1 of/)).toBeVisible();
  await playLesson(learner, { until: /^Revise the lesson/ });
  await expect(stat(learner, "Times done")).toHaveText(String(timesBefore));

  await say(
    learner,
    "Learner",
    "Redoes it for a better score: a fresh go; the end card says how it compares",
  );
  await learner
    .getByRole("button", { name: /^Redo for a better score|^Do it again/ })
    .click();
  await expect(firstStep).toBeVisible();
  await playLesson(learner, { until: /^Lesson done$/ });
  await expect(
    learner.getByText(/^New best: \d+% \(was \d+%\)$|^Your best stays \d+%/),
  ).toBeVisible();
  await sendPractice(learner);
  await open(learner, LESSON);
  await expect(stat(learner, "Times done")).toHaveText(String(timesBefore + 1));

  // Both goes reach her account, each with its own id.
  await expect
    .poll(goes, { timeout: 45_000, intervals: [1_000] })
    .toBeGreaterThanOrEqual(before + 2);

  const owner = await as("owner@heltz.test");
  await say(
    owner,
    "Owner",
    "Heltz's Theory page: the lesson, who finished it, the best, the goes it took",
  );
  await open(owner, `/school/${await schoolId("heltz")}/theory`);
  const row = owner.getByRole("row").filter({
    has: owner.getByRole("link", { name: TITLE }),
  });
  await expect(row).toBeVisible();
  const cells = row.getByRole("cell");
  // Begun, finished: at least Amina; goes: a number.
  await expect(cells.nth(2)).not.toHaveText("0");
  await expect(cells.nth(5)).toHaveText(/^\d+(\.\d+)?$/);
});
