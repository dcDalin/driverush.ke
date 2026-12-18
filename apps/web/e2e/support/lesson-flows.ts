/**
 * Playing a theory lesson through its own screens, as a learner does: the
 * bar's main button (Continue, Next step, Check, Lock it in, Knew it), an answer
 * when a question waits for one (the first choice; a wrong one is followed
 * by Try again, then Show me, as the lesson offers), Watch when a scene
 * must be watched first. Not a fast way through: every step is the
 * learner's, so the lesson saves and scores it as it would theirs.
 */
import { expect, type Locator, type Page } from "@playwright/test";

/**
 * Buttons inside a step that are not answers: words to look up, replays,
 * and a sign, a sound or a card that says itself again (`kit/sign-art.tsx`,
 * `kit/listen-pick.tsx`, `kit/name-it.tsx`).
 */
const NOT_ANSWERS =
  /see what|Watch again|Slow motion|means|Tap to hear|Hear it|Play the sign/i;

async function enabled(page: Page, name: RegExp) {
  const button = page.getByRole("button", { name }).last();
  if ((await button.count()) === 0) return null;
  if (!(await button.isVisible()) || !(await button.isEnabled())) return null;
  return button;
}

/**
 * The first visible button that is an answer. By its accessible name, not
 * only its text: "Watch again" and "Slow motion" are icon buttons whose
 * name is an `aria-label`.
 */
async function firstAnswer(buttons: Locator) {
  const n = await buttons.count();
  for (let i = 0; i < n; i += 1) {
    const button = buttons.nth(i);
    const name =
      (await button.getAttribute("aria-label")) ??
      (await button.textContent()) ??
      "";
    if (NOT_ANSWERS.test(name)) continue;
    if (await button.isVisible()) return button;
  }
  return null;
}

/**
 * Plays the open lesson (or a revise) to its end: "Lesson done", or back
 * on the cover after a revise. Gives up after `steps` tries (a press, or a
 * wait while a card counts down: a full go of a lesson with sound blocks
 * takes about 200).
 */
export async function playLesson(
  page: Page,
  { until, steps = 400 }: { until: RegExp; steps?: number },
) {
  const done = page.getByText(until).first();
  for (let i = 0; i < steps; i += 1) {
    if (await done.isVisible()) return;
    const main =
      (await enabled(
        page,
        /^(Finish|Continue|Next step|Next card|Next|Done revising)$/,
      )) ??
      (await enabled(page, /^Show me$/)) ??
      (await enabled(page, /^Try again$/)) ??
      (await enabled(page, /^(Check|Lock it in)$/)) ??
      // A card the learner rates themself: turned, then "Knew it"
      // (`kit/examiner-asks.tsx`, `kit/name-it.tsx`).
      (await enabled(page, /^(Show the answer|Knew it)$/)) ??
      (await enabled(page, /^Watch$/));
    if (main) {
      await main.click();
      await page.waitForTimeout(150);
      continue;
    }
    // A question waiting for an answer: the first one it offers.
    const step = page.locator('[data-block][aria-current="step"]');
    const answer = await firstAnswer(
      step.getByRole("button", { disabled: false, pressed: false }),
    );
    if (answer) {
      await answer.click();
      await page.waitForTimeout(150);
      continue;
    }
    // A scene still setting up, or an answer still rising into view.
    await page.waitForTimeout(400);
  }
  await expect(done).toBeVisible();
}
