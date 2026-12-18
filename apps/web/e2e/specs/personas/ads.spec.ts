/**
 * Paid ads (owner, 2026-12-03), shown to every learner but those on a
 * running school pass (owner, 2026-12-10: free and own-pass learners alike,
 * `seesPromotions`), one ad touch per scene. The demo's one ad, Savanna
 * Tyres (`seed/fixtures/promos/`), has a picture for every place, so
 * whichever place a scene draws is Savanna's:
 *
 *   - a lesson's street scene: the hoarding or the duka's board;
 *   - the board: the roof boards of the parked cars, or the classroom's
 *     banner when no school hangs its own.
 *
 * What a scene draws is a 3D picture, so the journey watches for the
 * picture the scene fetches. A learner on a running school pass gets none.
 */
import type { Page } from "@playwright/test";

import { open } from "../../support/flows";
import { expect, test } from "../../support/personas";
import { say } from "../../support/teach";

// A free lesson whose first street is a trading centre: a street of houses
// has no billboard and no duka board, so no ad (`placesForBuildings`).
const LESSON = "/theory/signs-and-signals/warning-signs";
const FREE_DRIVE = "/model-town-board/play?free=1";
const STREET_AD = /\/promo-media\/[^/]+\/(billboard|shop_board)\//;
const BOARD_AD = /\/promo-media\/[^/]+\/(top_board|banner)\//;
const ANY_AD =
  /\/promo-media\/[^/]+\/(billboard|shop_board|top_board|banner|logo)\//;

/**
 * Every ad picture the page fetches from now on; with `adIds`, only those
 * promotions' (the ads, not an exclusive livery's).
 */
function adsFetched(page: Page, adIds?: readonly string[]) {
  const seen: string[] = [];
  page.on("request", (r) => {
    const url = r.url();
    if (!ANY_AD.test(url)) return;
    if (adIds && !adIds.some((id) => url.includes(`/promo-media/${id}/`)))
      return;
    seen.push(url);
  });
  return seen;
}

test("a free learner sees an ad in a street scene and on the board", async ({
  as,
}) => {
  const learner = await as("esther@learner.test");

  await say(
    learner,
    "Learner",
    "Esther has no pass. A lesson's street: Savanna Tyres on a hoarding or a duka",
  );
  const street = learner.waitForRequest(STREET_AD);
  await open(learner, LESSON);
  await street;
  await expect(learner.getByRole("button", { name: "Watch" })).toBeVisible();

  await say(
    learner,
    "Learner",
    "Free drive on the board: the parked cars' roof boards, or the classroom's banner",
  );
  const board = learner.waitForRequest(BOARD_AD);
  await open(learner, FREE_DRIVE);
  await board;
});

test("a learner on a running school pass sees no ad", async ({ as, db }) => {
  // Amina is enrolled with Heltz and paid its pass (local_demo.sql).
  const learner = await as("amina@learner.test");
  // Only the ads' pictures count: an exclusive livery (Faras) is no ad, and
  // a learner without a school pass may wear one.
  const { data: ads } = await db.from("promos").select("id").eq("kind", "ad");
  const adIds = (ads ?? []).map((a) => a.id);
  const seen = adsFetched(learner, adIds);

  await say(
    learner,
    "Learner",
    "Amina is on Heltz's pass: the same street, with no ad on it",
  );
  await open(learner, LESSON);
  await expect(learner.getByRole("button", { name: "Watch" })).toBeVisible();
  await learner.waitForLoadState("networkidle");

  await say(learner, "Learner", "And the board, with no ad on it");
  await open(learner, FREE_DRIVE);
  await expect(
    learner.getByRole("button", { name: /More: restart, settings, zoom/ }),
  ).toBeVisible();
  await learner.waitForLoadState("networkidle");
  expect(seen).toEqual([]);
});
