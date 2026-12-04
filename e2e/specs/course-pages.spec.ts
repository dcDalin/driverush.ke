/**
 * The three courses' own pages open the same way: what the course is, then
 * one card with the course's picture and one main button, and how far the
 * learner is. Everything else on the page is under that. The board's and
 * the signs' pages are public (search finds them); theory's is behind the
 * sign-in wall (owner, 2026-12-04), so its learner signs up first.
 *
 * The theory page needs a build with theory on (`VITE_THEORY`): on any
 * other it is not found, and its journey skips itself.
 */
import { newLearner } from "../support/flows";
import { expect, say, test } from "../support/teach";

test("the board's page opens on its picture and one Start button", async ({
  page,
}) => {
  await page.goto("/model-town-board");
  await say(page, "Visitor", "Opens the board's page: one picture, one button");
  await expect(
    page.getByRole("heading", { level: 1, name: /Model Town Board/ }),
  ).toBeVisible();
  const main = page.getByRole("main");
  await expect(main.getByRole("link", { name: "Start level 1" })).toHaveCount(
    1,
  );
  // The picture is another way in for a tap, kept out of what is read
  // aloud (the button is the link that is read), so it is found as drawn:
  // a school's car on the 3D roundabout when a school has board pictures
  // (the full demo's do), else the roundabout drawn
  // (`components/course/course-cover.tsx`).
  await expect(
    main
      .locator(
        'img[alt*="roundabout"]:visible, svg[aria-label*="roundabout"]:visible',
      )
      .first(),
  ).toBeVisible();
  await expect(main.getByText("0 of 56")).toBeVisible();
  await expect(main.getByRole("heading", { name: "Units" })).toBeVisible();
});

test("the signs' page opens on one Start button, with the two trainers under it", async ({
  page,
}) => {
  await page.goto("/road-signs");
  await say(
    page,
    "Visitor",
    "Opens the signs' page: one button into the chart",
  );
  const trainers = page.getByRole("region", { name: "Road-sign trainers" });
  const start = trainers.getByRole("link", {
    name: "Start 10 signs",
    exact: true,
  });
  await expect(start).toHaveCount(1);
  await expect(start).toHaveAttribute("href", /\/road-signs\/pelican/);
  await expect(
    trainers.getByRole("heading", { name: "Two ways to practise" }),
  ).toBeVisible();
  await expect(
    trainers.getByRole("link", { name: /^Pelican chart:/ }),
  ).toBeVisible();
  await expect(
    trainers.getByRole("link", { name: /^3D signs:/ }),
  ).toBeVisible();
});

test("the theory page opens on one Start button beside its lessons", async ({
  page,
}) => {
  await page.goto("/");
  await newLearner(page, "theory-page");
  const response = await page.goto("/theory");
  test.skip(response?.status() === 404, "theory is off in this build");
  await say(
    page,
    "Learner",
    "Opens the theory page: one button, then the lessons",
  );
  await expect(
    page.getByRole("heading", { level: 1, name: /Driving theory/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Start: Stop or give way?" }),
  ).toBeVisible();
  await expect(page.getByText("0 of 73 lessons")).toBeVisible();

  // Every chapter is open, its lessons as a path: the first one is next.
  const main = page.getByRole("main");
  await expect(
    main.getByRole("heading", { level: 2, name: "Reading the road" }),
  ).toBeVisible();
  const first = main.getByRole("link", {
    name: "Stop or give way?, up next",
  });
  await expect(first).toHaveAttribute("aria-current", "step");
  await expect(first).toHaveAttribute(
    "href",
    /\/theory\/reading-the-road\/stop-or-give-way/,
  );

  await say(page, "Learner", "Switches to the course as cards");
  await main.getByRole("radio", { name: "Columns" }).click();
  await expect(page).toHaveURL(/view=columns/);
  await expect(
    main.getByRole("link", { name: "Stop or give way?, up next" }),
  ).toContainText("Lesson 1");
});
