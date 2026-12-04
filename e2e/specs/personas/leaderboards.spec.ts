/**
 * Points and leaderboards (owner, 2026-12-03): everyone, the learner's own
 * school, theory; this week or all time. A learner shows as "Halima A." with
 * their school, sees their own place, and can hide; a school's owner sees
 * the top of their class on the overview. Schools are never ranked.
 *
 * Halima (Blixen, seeded with points) hides herself and shows again before
 * the test ends, so the demo is left as the seed made it.
 */
import { open } from "../../support/flows";
import { expect, schoolId, test } from "../../support/personas";
import { say } from "../../support/teach";

const NAME = "Halima A.";
const SCHOOL = "Blixen Auto Driving School";

test("a learner finds herself on every board, hides, and shows again", async ({
  as,
  person,
}) => {
  const learner = await as("halima@learner.test");
  await say(
    learner,
    "Learner",
    "Halima opens the leaderboards: her first name, her initial, her school",
  );
  await open(learner, "/leaderboard?period=all");
  const everyone = learner.getByRole("list", { name: "Everyone, all time" });
  const me = everyone.getByRole("listitem").filter({ hasText: NAME });
  await expect(me).toContainText(SCHOOL);
  await expect(me).toContainText("(you)");
  // Her own place, pinned under the board.
  const place = learner.getByRole("region", { name: "Your place" });
  await expect(place).toContainText(NAME);
  await expect(place).toContainText(/#\d+/);

  await say(
    learner,
    "Learner",
    "My school: only Blixen's students; Theory: lessons only",
  );
  await learner.getByRole("tab", { name: "My school" }).click();
  await expect(learner).toHaveURL(/tab=school/);
  await expect(
    learner
      .getByRole("list", { name: `${SCHOOL}, all time` })
      .getByRole("listitem")
      .filter({ hasText: NAME }),
  ).toBeVisible();
  await learner.getByRole("tab", { name: "Theory" }).click();
  await expect(learner).toHaveURL(/tab=theory/);
  await expect(
    learner.getByRole("list", { name: "Theory, all time" }),
  ).toBeVisible();

  await say(learner, "Learner", "This week: a new week starts every Monday");
  await learner.getByRole("radio", { name: "This week" }).click();
  // The week is the default: the address drops "period".
  await expect(learner).not.toHaveURL(/period=all/);
  await expect(
    learner
      .getByRole("list", { name: "Theory, this week" })
      .or(learner.getByText(/No points yet this week/)),
  ).toBeVisible();

  try {
    await say(
      learner,
      "Learner",
      "Hides herself in her settings: she keeps her points, nobody sees her",
    );
    await open(learner, "/account/settings");
    const visible = learner.getByRole("switch", {
      name: "Show me on leaderboards",
    });
    await expect(visible).toBeChecked();
    await visible.click();
    await expect(
      learner.getByText("You're hidden from the leaderboards."),
    ).toBeVisible();

    const guest = await person();
    await say(guest, "Guest", "Someone else looks: Halima is not listed");
    await open(guest, "/leaderboard?period=all");
    await expect(
      guest.getByRole("list", { name: "Everyone, all time" }),
    ).toBeVisible();
    await expect(
      guest
        .getByRole("list", { name: "Everyone, all time" })
        .getByText(NAME, { exact: true }),
    ).toHaveCount(0);
  } finally {
    await say(learner, "Learner", "Shows herself again");
    await open(learner, "/account/settings");
    const visible = learner.getByRole("switch", {
      name: "Show me on leaderboards",
    });
    if (!(await visible.isChecked())) {
      await visible.click();
      await expect(
        learner.getByText("You're on the leaderboards."),
      ).toBeVisible();
    }
  }
  await open(learner, "/leaderboard?period=all");
  await expect(
    learner
      .getByRole("list", { name: "Everyone, all time" })
      .getByRole("listitem")
      .filter({ hasText: NAME }),
  ).toBeVisible();
});

test("a school owner sees the top of the class on the overview", async ({
  as,
}) => {
  const owner = await as("owner@blixen.test");
  await say(
    owner,
    "Owner",
    "The overview shows the top of the class this week: Blixen's own students",
  );
  await open(owner, `/school/${await schoolId("blixen")}`);
  await expect(
    owner.getByRole("heading", { name: "Top of the class this week" }),
  ).toBeVisible();
  await expect(
    owner
      .getByRole("list", { name: "Top of the class this week" })
      .or(owner.getByText(/No points yet this week/)),
  ).toBeVisible();
});
