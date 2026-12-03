/**
 * A first visit, with theory on: the landing page opens on lesson 1's
 * first question, playable where the visitor lands. Answering it and
 * pressing the one button carries the answer into the lesson (which opens
 * at its second block), and home is the learner's own when they come back.
 *
 * Theory is a build switch (`VITE_THEORY`): on a build without it the
 * home page is the board's, and this spec skips itself.
 */
import { type Page } from "@playwright/test";

import { expect, say, test } from "../support/teach";

/** The landing page's one button: drawn twice, shown once (phone, desktop). */
// The page's one button: under the headline, and again under the question
// once it is answered (the first on the page is the one a visitor meets).
const mainButton = (page: Page, name: string) =>
  page.locator("main a:visible", { hasText: name }).first();

async function openLanding(page: Page) {
  await page.goto("/");
  const title = page.getByRole("heading", {
    level: 1,
    name: /Learn it by doing/,
  });
  test.skip(!(await title.isVisible()), "theory is off in this build");
}

test("a first visit answers the opening question and carries on into lesson 1", async ({
  page,
}) => {
  await openLanding(page);
  await say(
    page,
    "Guest",
    "Lands on the home page: one question, one button, no account asked for",
  );
  await expect(mainButton(page, "Start lesson 1")).toBeVisible();
  await expect(
    page.getByText("The road looks clear. A matatu is far off on your right."),
  ).toBeVisible();

  await say(page, "Guest", "Answers it right there, and the road plays it out");
  await page
    .getByRole("group", { name: "Your answer" })
    .getByRole("button", { name: "Stop at the line, then go" })
    .click();
  await expect(page.getByText("That's the one.")).toBeVisible();

  await say(
    page,
    "Guest",
    "Keeps going: the lesson opens on that question, their answer picked",
  );
  await mainButton(page, "Keep going").click();
  await expect(page).toHaveURL(/\/theory\/reading-the-road\/stop-or-give-way/);
  // A guest is told, on every lesson page, that nothing is kept.
  await expect(page.getByTestId("guest-banner")).toContainText(
    "Your progress is not saved.",
  );
  // The answer given on the home page is carried in, not asked again: one
  // tap on Lock it in plays it out with the lesson's own verdict.
  await expect(
    page.getByRole("button", { name: "Stop at the line, then go" }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Lock it in" }).click();
  await expect(
    page.getByText(/the boda boda you could not see went past/).first(),
  ).toBeVisible();

  await say(
    page,
    "Learner",
    "Back on home, the page is theirs: what should we do today?",
  );
  await page.goto("/");
  await expect(
    page.getByRole("heading", { level: 1, name: /What should we do today/ }),
  ).toBeVisible();
  const courses = page.getByRole("region", { name: "Your courses" });
  // Theory first, the course they are in: its next lesson, and Continue.
  await expect(
    courses
      .getByText(/Next up: .*(Stop or give way|Red, amber, green)/)
      .first(),
  ).toBeVisible();
  await expect(
    courses.getByRole("link", { name: "Continue" }).first(),
  ).toBeVisible();
});

test("the other courses are a tap away, as tiles under the question", async ({
  page,
}) => {
  await openLanding(page);
  await say(page, "Guest", "Scrolls on: the three courses, each a way in");
  const courses = page.getByRole("region", {
    name: "Three courses. One test.",
  });
  await expect(courses.getByRole("link")).toHaveCount(3);
  await expect(
    courses.getByRole("link", { name: /Model Town Board/ }),
  ).toHaveAttribute("href", /\/model-town-board\/play/);
  await expect(
    courses.getByRole("link", { name: /Road signs/ }),
  ).toHaveAttribute("href", /\/road-signs\//);
  await expect(
    courses.getByRole("link", { name: /Driving theory/ }),
  ).toHaveAttribute("href", /\/theory\/reading-the-road\/stop-or-give-way/);
});
