/**
 * Points and leaderboards (owner, 2026-12-03): everyone, the learner's own
 * school, theory; this week or all time. Owner, 2026-12-04: a learner shows
 * by their @username, linked to their profile, with their school; a private
 * profile is a lock and "h****" to other learners, never to their school; a
 * school's owner sees the top of their class on the overview. Schools are
 * never ranked.
 *
 * Halima (Blixen, seeded with points) goes private and public again before
 * the test ends, so the demo is left as the seed made it.
 */
import { newLearner, open } from "../../support/flows";
import { expect, schoolId, test } from "../../support/personas";
import { say } from "../../support/teach";

const SCHOOL = "Blixen Auto Driving School";

test("a learner finds herself by username, goes private, and shows again", async ({
  as,
  person,
  db,
}) => {
  const { data: profile } = await db
    .from("profiles")
    .select("username")
    .eq("email", "halima@learner.test")
    .single();
  const handle = `@${profile!.username}`;
  const masked = `@${profile!.username![0]}****`;

  const learner = await as("halima@learner.test");
  await say(
    learner,
    "Learner",
    "Halima opens the leaderboards: her username and her school",
  );
  await open(learner, "/leaderboard?period=all");
  const everyone = learner.getByRole("list", { name: "Everyone, all time" });
  const me = everyone.getByRole("listitem").filter({ hasText: handle });
  await expect(me).toContainText(SCHOOL);
  await expect(me).toContainText("(you)");
  // Her own place, pinned under the board.
  const place = learner.getByRole("region", { name: "Your place" });
  await expect(place).toContainText(handle);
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
      .filter({ hasText: handle }),
  ).toBeVisible();

  const other = await person();
  await other.goto("/");
  await newLearner(other, "board-peek");
  await say(
    other,
    "Learner",
    "Someone else opens Halima's profile from the board",
  );
  await open(other, "/leaderboard?period=all");
  await other
    .getByRole("list", { name: "Everyone, all time" })
    .getByRole("link", { name: handle })
    .click();
  await expect(other).toHaveURL(new RegExp(`/${profile!.username}$`));
  // The profile's own line: the address changes before the page is drawn,
  // and the board's rows name the school too.
  await expect(other.getByText(`Learning with ${SCHOOL}.`)).toBeVisible();

  try {
    await say(
      learner,
      "Learner",
      "Halima makes her profile private in her settings",
    );
    await open(learner, "/account/settings");
    await learner.getByRole("switch", { name: "Private profile" }).click();
    await learner.getByRole("button", { name: "Save profile" }).click();
    await expect(learner.getByText("Your profile is saved.")).toBeVisible();

    await say(
      other,
      "Learner",
      "The other learner sees a lock and h****, no link",
    );
    await open(other, "/leaderboard?period=all");
    const row = other
      .getByRole("list", { name: "Everyone, all time" })
      .getByRole("listitem")
      .filter({ hasText: masked });
    await expect(row.first()).toBeVisible();
    await expect(
      other.getByRole("list", { name: "Everyone, all time" }).getByText(handle),
    ).toHaveCount(0);
    await open(other, `/${profile!.username}`);
    await expect(
      other.getByText("This profile is private.", { exact: false }),
    ).toBeVisible();

    const owner = await as("owner@blixen.test");
    await say(owner, "Owner", "Her school still sees who she is");
    await open(owner, `/${profile!.username}`);
    await expect(owner.getByText("This profile is private")).toHaveCount(0);
    await expect(owner.getByText(`Learning with ${SCHOOL}.`)).toBeVisible();
  } finally {
    await say(learner, "Learner", "Halima goes public again");
    await open(learner, "/account/settings");
    const toggle = learner.getByRole("switch", { name: "Private profile" });
    if (await toggle.isChecked()) {
      await toggle.click();
      await learner.getByRole("button", { name: "Save profile" }).click();
      await expect(learner.getByText("Your profile is saved.")).toBeVisible();
    }
  }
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
