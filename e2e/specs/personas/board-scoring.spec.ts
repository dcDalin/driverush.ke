/**
 * A drive scored like a theory lesson (owner, 2026-12-03): a passed level
 * keeps its best as stars and a percentage, the levels list shows them, and
 * the level opens on its cover (the best, how often done, the first score)
 * with a way to redo it for a better score; a redo is a fresh go and the
 * best stays.
 *
 * Hassan (free, seeded) passed level 16, "Go straight", with a score: his
 * account brings it to a new phone. Steering the 3D car itself through
 * clicks is left to the unit tests of the board, its referee and the end
 * card (`docs/testing.md`, "Not walked end to end").
 */
import { open } from "../../support/flows";
import { expect, test } from "../../support/personas";
import { say } from "../../support/teach";

test("a learner's best drive shows on the list and on the level's cover, and a redo starts afresh", async ({
  as,
}) => {
  const learner = await as("hassan@learner.test");
  await say(
    learner,
    "Learner",
    "Hassan passed level 16, Go straight: the list shows its stars and best",
  );
  await open(learner, "/model-town-board/levels");
  await expect(
    learner.getByRole("link", {
      name: /^Level 16: Go straight\. .*Best \d+%\./,
    }),
  ).toBeVisible();
  await expect(
    learner
      .getByRole("img", { name: /^Best: [1-3] of 3 stars, \d+%$/ })
      .first(),
  ).toBeVisible();

  await say(
    learner,
    "Learner",
    "Opens it: the cover keeps his best, how often he did it, and two ways in",
  );
  await open(learner, "/model-town-board/play?level=drive-straight");
  const cover = learner.getByRole("region", { name: "Go straight" });
  await expect(cover).toBeVisible();
  await expect(cover).toContainText("Level 16 of 59 · Done");
  await expect(
    cover.getByRole("img", { name: /^Your best: [1-3] of 3 stars$/ }),
  ).toBeVisible();
  await expect(cover.getByText(/^\d+%$/).first()).toBeVisible();
  await expect(cover.getByText("Times done")).toBeVisible();

  await say(
    learner,
    "Learner",
    "Redo for a better score: a fresh go, his best stays",
  );
  await cover
    .getByRole("button", { name: /Redo for a better score|Drive it again/ })
    .click();
  await expect(cover).toHaveCount(0);
  await expect(
    learner.getByRole("button", { name: /More: restart, settings, zoom/ }),
  ).toBeVisible();
  // His best is kept: back on the list, the same stars.
  await open(learner, "/model-town-board/levels");
  await expect(
    learner.getByRole("link", {
      name: /^Level 16: Go straight\. .*Best \d+%\./,
    }),
  ).toBeVisible();
});
