/**
 * What is free and what a pass opens (owner, 2026-12-03): units 1 and 2 of
 * the board free in full, the opening of every later unit free up to its
 * first drive, one free mock test, three rounds a day in each sign trainer.
 * Everything locked is shown, never hidden, with the same gold "Pass" chip:
 *
 *   - a free learner sees the locks on the course map (`/learn`) and the levels
 *     list, and each unit says how much of it is free;
 *   - a free learner opens a walled level, or a walled level's `?task=`
 *     link, and meets the wall with what is free and what a pass opens;
 *   - the Pelican chart gives three rounds, then the day's limit card;
 *   - at most one offer card a session;
 *   - a learner with a pass sees no lock anywhere.
 */
import type { Page } from "@playwright/test";

import { boardLoaded, newLearner, open } from "../../support/flows";
import { expect, test } from "../../support/personas";
import { say } from "../../support/teach";

/** Level 16, "Turn right": past the roundabout's free opening. */
const WALLED = "/model-town-board/play?level=drive-right";
/** Level 15's task, "Turn left": a link to it is walled like the level. */
const WALLED_TASK = "/model-town-board/play?task=left";

const passChips = (page: Page) => page.locator('[data-chip="pass"]');

/** The course map, once it has read the phone's progress. */
async function openCourseMap(page: Page) {
  await open(page, "/learn");
  await expect(page.locator("[data-totals]")).not.toBeEmpty();
}

test("a free learner sees what is free and what needs a pass", async ({
  person,
}) => {
  const guest = await person();
  await guest.goto("/");
  await newLearner(guest, "paywall");
  await say(
    guest,
    "Learner",
    "Opens the course map: every lock is shown, with the same gold Pass chip",
  );
  await openCourseMap(guest);
  await expect(passChips(guest).first()).toBeVisible();
  // Each unit says how much of it is free: the first two all of it, the
  // later ones their opening.
  const unitFree = guest.locator("[data-unit-free]");
  await expect(unitFree.filter({ hasText: "All free" }).first()).toBeVisible();
  await expect(
    unitFree.filter({ hasText: /\d+ of \d+ free/ }).first(),
  ).toBeVisible();

  await say(
    guest,
    "Learner",
    "The levels list says the same: level 15 needs a pass, level 14 is free",
  );
  await open(guest, "/model-town-board/levels");
  await expect(
    guest.getByRole("link", { name: /^Level 15: .*Needs a pass\./ }),
  ).toBeVisible();
  await expect(
    guest.getByRole("link", {
      name: /^Level 14: Go straight\.(?!.*Needs a pass)/,
    }),
  ).toBeVisible();
  await expect(passChips(guest).first()).toBeVisible();
});

test("a free learner meets the wall, on a level and on a task's link", async ({
  as,
}) => {
  const learner = await as("esther@learner.test");
  await say(
    learner,
    "Learner",
    "Esther has no pass. She opens level 16: the wall, with what a pass opens",
  );
  await open(learner, WALLED);
  const wall = learner.getByRole("dialog", { name: /Level 16 needs a pass/ });
  await expect(wall).toBeVisible();
  // Free and with a pass, side by side, and the way to a pass.
  await expect(wall.locator("[data-compare]")).toBeVisible();
  await expect(wall.getByText("With a pass", { exact: true })).toBeVisible();

  await say(
    learner,
    "Learner",
    "A friend's link to level 15's task is walled the same way",
  );
  await open(learner, WALLED_TASK);
  await expect(
    learner.getByRole("dialog", { name: /Level 15 needs a pass/ }),
  ).toBeVisible();

  await say(
    learner,
    "Learner",
    "Level 14, Go straight, is free: it opens with no wall",
  );
  await open(learner, "/model-town-board/play?level=drive-straight");
  await expect(learner.getByText("Go straight").first()).toBeVisible();
  await expect(
    learner.getByRole("dialog", { name: /needs a pass/ }),
  ).toHaveCount(0);
});

test("the sign chart gives three free rounds a day, then says so", async ({
  person,
}) => {
  const guest = await person();
  await guest.goto("/");
  await newLearner(guest, "paywall");
  await say(
    guest,
    "Learner",
    "Practises the Pelican sign chart: three free rounds today",
  );
  await open(guest, "/road-signs/pelican");
  const left = guest.locator("[data-rounds-left]");
  await expect(left).toHaveAttribute("data-rounds-left", "3");
  for (const after of ["2", "1"]) {
    await guest
      .getByRole("button", { name: /^Start \d+ signs/ })
      .first()
      .click();
    await guest.getByRole("button", { name: "Exit trainer" }).click();
    await expect(left).toHaveAttribute("data-rounds-left", after);
  }
  await guest
    .getByRole("button", { name: /^Start \d+ signs/ })
    .first()
    .click();
  await guest.getByRole("button", { name: "Exit trainer" }).click();

  await say(
    guest,
    "Learner",
    "The fourth round is tomorrow's: the limit card, with what a pass opens",
  );
  const limit = guest.getByRole("region", { name: /today's 3 rounds/ });
  await expect(limit).toBeVisible();
  await expect(limit.locator("[data-compare]")).toBeVisible();
  await expect(
    limit.getByRole("link", { name: "invite a friend" }),
  ).toBeVisible();
  await expect(
    guest.getByRole("button", { name: /^Start \d+ signs/ }),
  ).toHaveCount(0);
});

test("one offer card a session, at most", async ({ as }) => {
  // Hassan (free, seeded) has driven past the roundabout's free opening:
  // the next level needs a pass, so the course map offers one.
  const learner = await as("hassan@learner.test");
  await say(
    learner,
    "Learner",
    "Hassan has no pass and has done the free levels: the course map offers one, once",
  );
  await openCourseMap(learner);
  const card = learner.locator("[data-offer]");
  await expect(card).toHaveCount(1);
  await expect(card).toContainText(/You've passed \d+ levels?\./);

  await say(
    learner,
    "Learner",
    "The rest of the visit is calm: the next pages show no card",
  );
  await open(learner, "/model-town-board");
  await open(learner, "/learn");
  await expect(learner.locator("[data-totals]")).not.toBeEmpty();
  await expect(learner.locator("[data-level]").first()).toBeVisible();
  await expect(card).toHaveCount(0);
});

test("a learner with a pass sees no lock", async ({ as }) => {
  const learner = await as("dan@learner.test");
  await say(
    learner,
    "Learner",
    "Dan has a pass: the course map and the levels show no lock and no chip",
  );
  await openCourseMap(learner);
  await expect(passChips(learner)).toHaveCount(0);
  await expect(learner.locator("[data-unit-free]")).toHaveCount(0);
  await open(learner, "/model-town-board/levels");
  await expect(learner.locator("[data-level]").first()).toBeVisible();
  await expect(
    learner.getByRole("link", { name: /Needs a pass\./ }),
  ).toHaveCount(0);

  await say(learner, "Learner", "Level 16 opens: no wall");
  await open(learner, WALLED);
  await boardLoaded(learner);
  await expect(
    learner.getByText("Turn right").filter({ visible: true }).first(),
  ).toBeVisible();
  await expect(
    learner.getByRole("dialog", { name: /needs a pass/ }),
  ).toHaveCount(0);
});
