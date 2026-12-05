/**
 * A learner looks after their own account (owner, 2026-12-04: accounts are
 * required, each with a name, a username and public or private):
 *
 *   - changes their name and username in settings: a taken username and one
 *     kept for DriveRush are told so as they type; the new one is their
 *     profile's address, and another learner sees the new name there;
 *   - changes their password: the wrong current one is refused; signed out,
 *     the new one signs them in.
 *
 * Going private is in `leaderboards.spec.ts`, notification switches in
 * `notifications.spec.ts`, a forgotten password in `learner-basics.spec.ts`.
 */
import { newLearner, open, signInWithPassword } from "../../support/flows";
import { expect, test } from "../../support/personas";
import { say } from "../../support/teach";

test("a learner changes their name, username and password, and others see the new name", async ({
  as,
  person,
  db,
}) => {
  test.setTimeout(150_000);
  const learner = await person();
  await learner.goto("/guides");
  const email = await newLearner(learner, "account");
  const { data: dan } = await db
    .from("profiles")
    .select("username")
    .eq("email", "dan@learner.test")
    .single();
  const taken = dan?.username ?? "";
  expect(taken).not.toBe("");

  await say(learner, "Learner", "Opens their settings: Profile and Password");
  await open(learner, "/account/settings");
  await expect(learner.getByText(`Signed in as ${email}.`)).toBeVisible();
  const username = learner.getByRole("textbox", { name: "Username" });

  await say(
    learner,
    "Learner",
    "Tries a username another learner has, then one kept for DriveRush",
  );
  await username.fill(taken);
  await expect(learner.getByText(`@${taken} is taken.`)).toBeVisible();
  await username.fill("console");
  await learner.getByRole("button", { name: "Save profile" }).click();
  await expect(
    learner.getByText("That username is kept for DriveRush.").first(),
  ).toBeVisible();

  const handle = `e2e_w${Date.now().toString(36).slice(-6)}`;
  await say(learner, "Learner", `Takes @${handle} and their full name`);
  await username.fill(handle);
  await expect(learner.getByText(`@${handle} is free.`)).toBeVisible();
  await learner
    .getByRole("textbox", { name: "Your name" })
    .fill("Wanjiru Kamau");
  await learner.getByRole("button", { name: "Save profile" }).click();
  await expect(learner.getByText("Your profile is saved.")).toBeVisible();

  await say(learner, "Learner", "Opens their profile at its new address");
  await learner.getByRole("link", { name: "Your profile" }).click();
  await expect(learner).toHaveURL(new RegExp(`/${handle}$`));
  await expect(learner.getByText("Wanjiru Kamau").first()).toBeVisible();

  const other = await as("dan@learner.test");
  await say(other, "Learner", "Another learner opens it and sees the new name");
  await open(other, `/${handle}`);
  await expect(other.getByText("Wanjiru Kamau").first()).toBeVisible();
  await expect(other.getByText("This profile is private")).toHaveCount(0);

  // ── The password ─────────────────────────────────────────────────────
  const fresh = "a-new-long-password-2026";
  await say(
    learner,
    "Learner",
    "Changes the password, typing the current one wrong first",
  );
  await open(learner, "/account/settings");
  await learner.getByLabel("Password now").fill("not-my-password-1");
  await learner.getByLabel("New password").fill(fresh);
  await learner.getByRole("button", { name: "Change password" }).click();
  await expect(
    learner
      .getByRole("alert")
      .filter({ hasText: "That is not your password now." }),
  ).toBeVisible();
  await learner.getByLabel("Password now").fill("driverush-local-1");
  await learner.getByLabel("New password").fill(fresh);
  await learner.getByRole("button", { name: "Change password" }).click();
  await expect(learner.getByText("Your new password is set.")).toBeVisible();

  await say(
    learner,
    "Learner",
    "Signs out from settings, and back in with the new password",
  );
  // Settings has its own Sign out, at the foot of the page.
  const reloaded = learner.waitForEvent("load");
  await learner
    .getByRole("main")
    .getByRole("button", { name: "Sign out" })
    .click();
  await reloaded;
  // Back on the landing page, signed out.
  await expect(learner).toHaveURL(/\/$/);
  await expect(
    learner
      .getByRole("banner")
      .getByRole("link", { name: "Sign in", exact: true }),
  ).toBeVisible();
  await signInWithPassword(learner, email, fresh);
  await open(learner, "/account/settings");
  await expect(learner.getByText(`Signed in as ${email}.`)).toBeVisible();
  await expect(learner.getByRole("textbox", { name: "Your name" })).toHaveValue(
    "Wanjiru Kamau",
  );
});
