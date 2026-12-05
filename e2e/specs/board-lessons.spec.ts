/**
 * The board course's lessons on the phone most learners have (owner,
 * 2026-12-04): an iPhone SE in Safari, its bars showing (375 x 548; a
 * question that fits there fits the bare 375 x 667). Every board lesson is
 * played through by a new learner, and at every question:
 *
 * - the step fits between the top bar and the step bar, nothing under
 *   either, so nothing has to be scrolled to answer it;
 * - every answer is a thumb's target, 44px or more.
 *
 * A teaching card may run longer than the screen (its words are read, then
 * Continue); a question may not. Then a learner's journey: a wrong move, its
 * reason and the move crossed out, the right one, the end card, and the
 * drive the lesson leads to.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { expect, type Page } from "@playwright/test";

import { BOARD_LESSON_FILES } from "../../app/content/board/lessons";
import { newLearner } from "../support/flows";
import { say, test } from "../support/teach";

/** Each block's tag, by its id, from the lesson's own file. */
function blockTags(file: string): Map<string, string> {
  const source = readFileSync(
    join(import.meta.dirname, "../../app/content/board", file),
    "utf8",
  );
  return new Map(
    [...source.matchAll(/^<(\w+) id="([^"]+)"/gm)].map((m) => [m[2]!, m[1]!]),
  );
}

/** Blocks that are read, not answered: they may run past the screen. */
const READ = new Set(["Teach", "WorkedExample", "Read"]);
/** Buttons in a step that are not answers. */
const NOT_ANSWERS =
  /Undo|hint|see what|means|½×|What if|shortest way|Another correct way|long way round|Through the parking/i;
const TARGET = 44;

async function enabled(page: Page, name: RegExp) {
  const button = page.getByRole("button", { name }).last();
  if ((await button.count()) === 0) return null;
  if (!(await button.isVisible()) || !(await button.isEnabled())) return null;
  return button;
}

/** The active step fits between the bars, and its answers are thumb-sized. */
async function expectFits(page: Page, id: string) {
  const fit = await page.evaluate((blockId) => {
    const step = document.querySelector(
      `[data-block="${CSS.escape(blockId)}"]`,
    );
    const bar = document.querySelector(".step-bar");
    const top = document.querySelector("header");
    if (!step || !bar || !top) return null;
    const box = step.getBoundingClientRect();
    const answers = [...step.querySelectorAll("button")]
      // A word to tap for more (`<Term>`, `<Peek>`) is in the text, not an answer.
      .filter((b) => !b.hasAttribute("aria-haspopup"))
      .filter((b) => !/Undo|hint|see what|means/i.test(b.textContent ?? ""))
      .map((b) => b.getBoundingClientRect())
      .filter((r) => r.width > 0 && r.height > 0)
      .map((r) => Math.min(r.width, r.height));
    return {
      height: box.height,
      room:
        bar.getBoundingClientRect().top - top.getBoundingClientRect().bottom,
      smallest: answers.length
        ? Math.min(...answers)
        : Number.POSITIVE_INFINITY,
    };
  }, id);
  expect(fit, `${id}: the step and both bars are on the page`).not.toBeNull();
  expect(
    fit!.height,
    `${id}: the question fits between the bars (${Math.round(fit!.height)}px in ${Math.round(fit!.room)}px)`,
  ).toBeLessThanOrEqual(fit!.room + 1);
  expect(
    fit!.smallest,
    `${id}: every answer is a thumb's target`,
  ).toBeGreaterThanOrEqual(TARGET - 0.5);
}

/** Makes one pair in a `<Match>`: the first open card with each other. */
async function matchOnePair(page: Page, step: ReturnType<Page["locator"]>) {
  const count = async () =>
    Number(/(\d+) of \d+ matched/.exec((await step.textContent()) ?? "")?.[1]);
  const before = await count();
  const open = step.getByRole("button", { disabled: false });
  const n = await open.count();
  for (let j = 1; j < n; j += 1) {
    const cards = step.getByRole("button", { disabled: false });
    if ((await cards.count()) < 2) return;
    await cards.nth(0).click();
    await cards.nth(Math.min(j, (await cards.count()) - 1)).click();
    await page.waitForTimeout(250);
    if ((await count()) > before) return;
  }
}

/** Plays the open board lesson to its end card, checking each question. */
async function playAndMeasure(
  page: Page,
  tags: Map<string, string>,
  { measure = true }: { measure?: boolean } = {},
) {
  // Not measuring: every question counts as measured already.
  const measured = new Set<string>(measure ? [] : tags.keys());
  const done = page.getByText("Lesson done").first();
  let typed = 0;
  for (let i = 0; i < 200; i += 1) {
    if (await done.isVisible()) return measured;
    const step = page.locator('[data-block][aria-current="step"]');
    const id = (await step.count())
      ? await step.getAttribute("data-block")
      : null;
    const tag = id ? tags.get(id) : undefined;
    // A question, the first time it is on screen, before it is answered.
    if (id && tag && !READ.has(tag) && !measured.has(id)) {
      await page.waitForTimeout(400);
      // The page brings the new step into view; measure it settled there.
      await step.scrollIntoViewIfNeeded();
      await expectFits(page, id);
      measured.add(id);
    }
    const main =
      (await enabled(page, /^(Finish|Continue|Next step|Start|Next)$/)) ??
      (await enabled(page, /^Show me$/)) ??
      (await enabled(page, /^Try again$/)) ??
      (await enabled(page, /^(Check|Lock it in)$/));
    if (main) {
      await main.click();
      await page.waitForTimeout(150);
      continue;
    }
    // A typed answer: a new number each try (one already tried is refused),
    // until it is right or Show me gives it.
    if (tag === "TypeIn") {
      const box = step.getByRole("textbox");
      if ((await box.count()) > 0 && (await box.isEditable())) {
        typed += 1;
        await box.fill(String(typed * 7));
        await page.waitForTimeout(150);
        const check = await enabled(page, /^Check$/);
        if (check) await check.click();
        await page.waitForTimeout(150);
        continue;
      }
    }
    // Matching pairs: a card, then each other card in turn until a pair
    // is made (a wrong pair is a miss, as a learner's would be).
    if (tag === "Match") {
      await matchOnePair(page, step);
      continue;
    }
    const answer = step
      .getByRole("button", { disabled: false, pressed: false })
      // Not a word to tap for more, nor the table's Watch again and ½×.
      .and(step.locator("button:not([aria-haspopup]):not([title])"))
      .filter({ hasNotText: NOT_ANSWERS })
      .first();
    if ((await answer.count()) > 0 && (await answer.isVisible())) {
      await answer.click();
      await page.waitForTimeout(150);
      continue;
    }
    await page.waitForTimeout(400);
  }
  await expect(done).toBeVisible();
  return measured;
}

const LESSONS = Object.entries(BOARD_LESSON_FILES);

// The smaller of the two screens only (2026-12-05: half the time, the same
// cover): a question that fits 548 fits 667, where it has more room. The
// full 667 screen is still walked by the journey below.
const SAFARI_HEIGHT = 548;

test.describe(`board lessons on an iPhone SE in Safari, its bars showing (375 x ${SAFARI_HEIGHT})`, () => {
  test.use({ viewport: { width: 375, height: SAFARI_HEIGHT } });
  // A whole lesson, every step a learner's: a few minutes on the table,
  // more in CI, where the 3D is drawn without a GPU (the roundabout's
  // lesson took over 4 minutes there).
  test.setTimeout(process.env.CI ? 420_000 : 240_000);

  for (const [lessonId, file] of LESSONS) {
    test(`${lessonId}: every question fits on the screen`, async ({ page }) => {
      await page.goto("/");
      await newLearner(page, "board-lesson");
      await page.goto(`/model-town-board/learn/${lessonId}`);
      await say(page, "Learner", `Plays ${lessonId} on a small phone`);
      const tags = blockTags(file);
      const measured = await playAndMeasure(page, tags);
      const questions = [...tags].filter(([, tag]) => !READ.has(tag));
      expect(measured.size).toBe(questions.length);
    });
  }
});

test.describe("a learner learns the roundabout, then drives it", () => {
  test.use({ viewport: { width: 375, height: 667 } });
  // The whole lesson as a learner plays it: each look watched, each route
  // driven before its verdict.
  test.setTimeout(240_000);

  test("a wrong move is crossed out with its reason; the right one leads to the drive", async ({
    page,
  }) => {
    await page.goto("/");
    await newLearner(page, "roundabout");
    await page.goto("/model-town-board/learn/roundabout-ways");
    await say(page, "Learner", "Opens the roundabout lesson");
    const step = page.locator('[data-block][aria-current="step"]');
    // Up to the first route to plan.
    for (let i = 0; i < 40; i += 1) {
      if ((await step.getAttribute("data-block")) === "plan-left") break;
      const main =
        (await enabled(page, /^(Continue|Next step|Start|Lock it in)$/)) ??
        null;
      if (main) await main.click();
      else {
        // An answer, not a word to tap for more or Watch again; none (the
        // car still driving its step): wait for it.
        const answer = step
          .locator("button:not([aria-haspopup]):not([title]):enabled")
          .first();
        if (await answer.count()) await answer.click();
        else await page.waitForTimeout(400);
      }
      await page.waitForTimeout(200);
    }
    await expect(step).toHaveAttribute("data-block", "plan-left");

    await say(page, "Learner", "Plans it wrong: straight on at the roundabout");
    await step.getByRole("button", { name: "Straight on" }).click();
    await page.getByRole("button", { name: "Check" }).click();
    // Check drives the whole route first; the verdict lands as it arrives.
    await expect(page.getByText("Watch…")).toBeVisible();
    await expect(page.getByText("Not quite.")).toBeVisible({ timeout: 15_000 });
    // The reason says where that move really goes (`whyOff`).
    await expect(
      page.getByText(
        /Straight on at the roundabout takes you to the top of the dual carriageway, away from the green box/,
      ),
    ).toBeVisible({ timeout: 10_000 });
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(
      step.getByRole("button", { name: "Straight on" }),
    ).toBeDisabled();

    await say(page, "Learner", "Plans it right: left at the roundabout");
    await step.getByRole("button", { name: "Left", exact: true }).click();
    await page.getByRole("button", { name: "Check" }).click();
    await expect(
      page.getByText("That reaches the green box by a correct way."),
    ).toBeVisible({ timeout: 15_000 });

    await say(page, "Learner", "Finishes the lesson");
    await playAndMeasure(
      page,
      blockTags(BOARD_LESSON_FILES["roundabout-ways"]!),
      { measure: false },
    );
    await expect(page.getByText("Lesson done")).toBeVisible();
    const next = page.getByRole("link", {
      name: /^Next: Drive it: Go straight/,
    });
    await expect(next).toBeVisible();
    await next.click();
    await expect(page).toHaveURL(
      /\/model-town-board\/play\?level=drive-straight/,
    );
  });
});
