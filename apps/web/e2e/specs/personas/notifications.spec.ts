/**
 * Notifications (owner, 2026-11-30), as the people at Heltz live them:
 *
 *   - the CBD admin adds a learner who already has an account: the owner's
 *     bell lights up live, with no reload, and the learner hears the school
 *     invites them;
 *   - the owner turns "Students added" off in the app: the next one tells
 *     them nothing;
 *   - the learner pays and joins: the owner and the admin who added them
 *     both hear, and the owner gets the email (Mailpit), sent by the
 *     database's queue and the Edge Function;
 *   - "Stop only these" in that email turns that kind's email off.
 */
import { freshEmail, signUp } from "../../support/flows";
import { latestEmail } from "../../support/mail";
import {
  expect,
  schoolId,
  sendQueuedEmails,
  test,
} from "../../support/personas";
import {
  addStudent,
  notificationBell,
  payOnPaystack,
} from "../../support/school-flows";
import { say } from "../../support/teach";

test(
  "a school hears what happens, live, and each person chooses how",
  { tag: "@smoke" },
  async ({ as, person, db }) => {
    const heltz = await schoolId("heltz");
    const base = `/school/${heltz}`;
    // Start from the seed's switches, even after a run that stopped half way
    // (it turns some off and puts them back only at its end).
    const { data: ownerRow } = await db
      .from("profiles")
      .select("id")
      .eq("email", "owner@heltz.test")
      .single();
    await db
      .from("notification_preferences")
      .delete()
      .eq("user_id", ownerRow!.id);

    const owner = await as("owner@heltz.test");
    await owner.goto(base);
    const bell = notificationBell(owner);
    // Start from a quiet bell: whatever came before is read.
    await bell.click();
    const panel = owner.getByRole("dialog", { name: "Notifications" });
    const markAll = panel.getByRole("button", { name: "Mark all read" });
    if (await markAll.isVisible()) await markAll.click();
    await owner.keyboard.press("Escape");
    await expect(bell).toHaveAccessibleName("Notifications, none unread");

    // A learner with an account; the CBD admin adds them.
    const email = freshEmail("bell");
    const learner = await person();
    await learner.goto("/guides");
    await signUp(learner, email);

    await say(
      owner,
      "Owner",
      "Has Heltz open while the CBD admin adds a student",
    );
    const admin = await as("cbd.admin@heltz.test");
    await addStudent(admin, base, email, "Nairobi CBD");

    await say(owner, "Owner", "The bell lights up at once, with no reload");
    await expect(bell).toHaveAccessibleName(/Notifications, [1-9]\d* unread/);
    await bell.click();
    // This run's learner: a retry finds the first attempt's row too.
    await expect(
      panel.getByText(`Heltz CBD Admin added ${email}`),
    ).toBeVisible();
    await panel.getByRole("button", { name: "Mark all read" }).click();
    await expect(bell).toHaveAccessibleName("Notifications, none unread");
    await owner.keyboard.press("Escape");

    await say(learner, "Learner", "Hears in the app that Heltz invites them");
    await learner.goto("/account/notifications");
    // By role: while the list streams in, the copy this phone kept stays in
    // the page hidden beside it, and a role lookup skips hidden rows.
    const invited = learner.getByRole("link", {
      name: /Heltz Driving Academy invites you/,
    });
    await expect(invited).toBeVisible();
    // Like the invite email, it opens the school's pay page.
    await expect(invited).toHaveAttribute(
      "href",
      /^\/pass\?invite=[0-9a-f-]+$/,
    );

    // ── The owner chooses: no more "students added" in the app ─────────────
    await say(
      owner,
      "Owner",
      'Turns off "Students added" in the app: too busy for that',
    );
    await owner.goto("/account/notifications/settings");
    const heltzPrefs = owner.locator("section", {
      has: owner.getByRole("heading", { name: "Heltz Driving Academy" }),
    });
    const added = heltzPrefs
      .locator("li", { hasText: "Students added" })
      .getByRole("switch", { name: "In the app" });
    await added.click();
    await expect(added).not.toBeChecked();
    await addStudent(admin, base, freshEmail("quiet"), "Nairobi CBD");
    await owner.goto(base);
    await expect(bell).toHaveAccessibleName("Notifications, none unread");

    // ── The learner pays: both people who matter hear, the owner by email ──
    await say(
      learner,
      "Learner",
      "Joins by paying Heltz's pass; the owner and the admin who added them hear",
    );
    const since = Date.now();
    await learner.goto("/account/schools");
    await learner.getByRole("link", { name: "Join" }).click();
    await learner.getByRole("button", { name: "Pay KES 700" }).click();
    await payOnPaystack(learner);

    await expect(bell).toHaveAccessibleName(/Notifications, [1-9]\d* unread/);
    await admin.goto(base);
    await notificationBell(admin).click();
    await expect(
      admin
        .getByRole("dialog", { name: "Notifications" })
        .getByText(/ joined$/)
        .first(),
    ).toBeVisible();

    // The database queued the email; its minute job would send it. Now:
    const sent = await sendQueuedEmails();
    expect(sent.retry).toBe(0);
    const mail = await latestEmail("owner@heltz.test", / joined$/, since);
    expect(mail.text).toContain("Unsubscribe from all emails: ");
    expect(mail.text).toContain("Or stop only");

    // ── One tap in the email stops that kind's email ───────────────────────
    await say(owner, "Owner", 'Taps "stop only these" in the email');
    const stop = /https?:\/\/\S+\/account\/notifications\/stop\?t=\S+/.exec(
      mail.text,
    )?.[0];
    expect(stop).toBeTruthy();
    const stopUrl = new URL(stop ?? "");
    await owner.goto(`${stopUrl.pathname}${stopUrl.search}`);
    await owner.getByRole("button", { name: "Stop these emails" }).click();
    await expect(owner.getByRole("status")).toContainText("Done.");

    // Put the owner's choices back as the seed left them.
    await owner.goto("/account/notifications/settings");
    await added.click();
    await expect(added).toBeChecked();
    const joinedEmail = heltzPrefs
      .locator("li", { hasText: "A student paid and joined" })
      .getByRole("switch", { name: "Email" });
    await expect(joinedEmail).not.toBeChecked();
    await joinedEmail.click();
    await expect(joinedEmail).toBeChecked();
  },
);
