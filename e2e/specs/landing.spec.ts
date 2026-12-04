/**
 * The home page leads with the Model Town Board (owner, 2026-12-03: the
 * board first, then the road signs, then theory). Owner, 2026-12-04:
 * accounts are required, so `/` is the public landing page and its one
 * button makes the account first, then opens level 1; nothing is playable
 * signed out. A signed-in learner never sees it: `/` sends them to `/home`,
 * "What should we do today?", with the board's Continue first.
 *
 * Theory is a build switch (`VITE_THEORY`): its section on the landing
 * page is checked only on a build with it on.
 */
import { type Page } from "@playwright/test";

import { newLearner } from "../support/flows";
import { expect, say, test } from "../support/teach";

/** The board's card on the landing page: the one rush button. */
const startFree = (page: Page) =>
  page.locator("#home-next").getByRole("link", { name: "Start free" });

test("a first visit leads with the board; its button makes the account, then level 1", async ({
  page,
}) => {
  await page.goto("/");
  await say(
    page,
    "Visitor",
    "Lands on the home page: the board, one button, a free account",
  );
  await expect(
    page.getByRole("heading", { level: 1, name: /Pass the Model Town Board/ }),
  ).toBeVisible();
  await expect(startFree(page)).toHaveAttribute(
    "href",
    /^\/sign-up\?next=%2Fmodel-town-board%2Fplay%3Flevel%3Dfirst-drive/,
  );
  await expect(
    page.getByRole("link", { name: "I already have an account" }),
  ).toHaveAttribute("href", "/sign-in?next=%2Fhome");

  await say(page, "Visitor", "Scrolls on: the road signs come second");
  const signs = page.getByRole("region", { name: /Then the signs/ });
  await expect(signs.getByRole("link", { name: /^3D signs/ })).toBeVisible();
  await expect(
    signs.getByRole("link", { name: /^Pelican chart/ }),
  ).toBeVisible();

  await say(page, "Visitor", "Starts: the account comes first");
  await startFree(page).click();
  await expect(page).toHaveURL(/\/sign-up\?next=/);
  await expect(
    page.getByRole("heading", { name: /Create your account/ }),
  ).toBeVisible();
});

test("theory comes third, its first question shown, answered after sign-up", async ({
  page,
}) => {
  await page.goto("/");
  const theory = page.getByRole("region", { name: /And the theory/ });
  test.skip((await theory.count()) === 0, "theory is off in this build");
  await say(page, "Visitor", "Further down: theory's first question, shown");
  await expect(theory.getByText("Stop at the line, then go")).toBeVisible();
  await expect(theory.getByRole("button")).toHaveCount(0);
  await expect(
    theory.getByRole("link", { name: /Answer it in lesson 1/ }),
  ).toHaveAttribute("href", /^\/sign-up\?next=%2Ftheory%2F/);
});

test("a signed-in learner gets their own home, the board's Continue first", async ({
  page,
}) => {
  await page.goto("/");
  await newLearner(page, "home");
  await say(page, "Learner", "Signed in, the home page is their own");
  await page.goto("/");
  await expect(page).toHaveURL(/\/home$/);
  // Level 1 done, as the game saves it.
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
  await say(page, "Learner", "The other courses wait under it, signs first");
  await expect(
    main.getByRole("heading", { name: "Your other courses" }),
  ).toBeVisible();
  await expect(main.getByRole("link", { name: /Road signs/ })).toBeVisible();
});
