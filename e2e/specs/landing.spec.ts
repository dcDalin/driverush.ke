/**
 * The home page leads with the Model Town Board (owner, 2026-12-03: the
 * board first, then the road signs, then theory). A first visit is one
 * button into level 1, the signs under it; a learner who has begun gets
 * their own page with the board's Continue first.
 *
 * Theory is a build switch (`VITE_THEORY`): its section on the landing
 * page is checked only on a build with it on.
 */
import { type Page } from "@playwright/test";

import { expect, say, test } from "../support/teach";

/** The board's card on the landing page: the one rush button. */
const startLevelOne = (page: Page) =>
  page.locator("#home-next").getByRole("link", { name: "Start level 1" });

test("a first visit leads with the board, one tap into level 1", async ({
  page,
}) => {
  await page.goto("/");
  await say(
    page,
    "Guest",
    "Lands on the home page: the board, one button, no account asked for",
  );
  await expect(
    page.getByRole("heading", { level: 1, name: /Pass the Model Town Board/ }),
  ).toBeVisible();
  await expect(startLevelOne(page)).toBeVisible();
  await expect(startLevelOne(page)).toHaveAttribute(
    "href",
    /\/model-town-board\/play\?level=first-drive/,
  );
  await expect(
    page.getByRole("button", { name: "I already have an account" }),
  ).toBeVisible();

  await say(page, "Guest", "Scrolls on: the road signs come second");
  const signs = page.getByRole("region", { name: /Then the signs/ });
  await expect(signs.getByRole("link", { name: /^3D signs/ })).toBeVisible();
  await expect(
    signs.getByRole("link", { name: /^Pelican chart/ }),
  ).toBeVisible();

  await say(page, "Guest", "Starts level 1: the game opens at once");
  await startLevelOne(page).click();
  await expect(page).toHaveURL(/\/model-town-board\/play\?level=first-drive/);
});

test("theory comes third, its first question playable", async ({ page }) => {
  await page.goto("/");
  const theory = page.getByRole("region", { name: /And the theory/ });
  test.skip((await theory.count()) === 0, "theory is off in this build");
  await say(page, "Guest", "Further down: theory, a question to try");
  await theory
    .getByRole("group", { name: "Your answer" })
    .getByRole("button", { name: "Stop at the line, then go" })
    .click();
  await expect(theory.getByText("That's the one.")).toBeVisible();
  await theory.getByRole("link", { name: "Keep going" }).click();
  await expect(page).toHaveURL(/\/theory\/reading-the-road\/stop-or-give-way/);
});

test("a learner who has begun gets the board's Continue first", async ({
  page,
}) => {
  await page.goto("/");
  // Level 1 done, as the game saves it (the same visit: a guest's
  // progress lasts the tab).
  await page.evaluate(() =>
    localStorage.setItem(
      "driverush:board",
      JSON.stringify({
        state: { learned: ["lv:first-drive"], bestStars: {} },
        version: 0,
      }),
    ),
  );
  await page.reload();
  await say(page, "Learner", "Back on home: what should we do today?");
  await expect(
    page.getByRole("heading", { level: 1, name: /What should we do today/ }),
  ).toBeVisible();
  const main = page.getByRole("main");
  await expect(
    main.getByRole("link", { name: /Continue: level 2/ }).first(),
  ).toBeVisible();
  await expect(main.getByText("1 of 59").first()).toBeVisible();
  await say(page, "Learner", "The other courses wait under it, signs first");
  await expect(
    main.getByRole("heading", { name: "Your other courses" }),
  ).toBeVisible();
  await expect(main.getByRole("link", { name: /Road signs/ })).toBeVisible();
});
