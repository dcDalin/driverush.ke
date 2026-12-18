/**
 * An owner's first week after the hand-over, on a school of the spec's own
 * (so the demo schools' prices stay as the other journeys expect):
 *
 *   - DriveRush staff turn down the bank the owner sent, saying why; the
 *     owner reads why on their dashboard and by email, sends another, and
 *     staff approve it;
 *   - the owner tries a price below the floor (refused), then sets one;
 *   - renames a branch;
 *   - invites an admin, thinks better of it and withdraws the invite;
 *   - accepts DriveRush's deal on Agreement (until then the school adds
 *     no students; owner, 2026-12-11);
 *   - adds a student who lets the invite lapse (a week passes), and sends
 *     it again: it is open another 7 days;
 *   - reads all of it on Activity, in their school's own words.
 *
 * The rest of getting ready (profile, logo, branches, the first price) is in
 * `owner-gets-ready.spec.ts`.
 */
import { freshEmail, signUp } from "../../support/flows";
import { latestEmail, linkIn } from "../../support/mail";
import { expect, test } from "../../support/personas";
import {
  acceptMemberInvite,
  addAdmin,
  addBranch,
  addStudent,
  createSchool,
  sendBank,
  slugFor,
} from "../../support/school-flows";
import { say } from "../../support/teach";

test("an owner's week: a bank turned down and sent again, the price, a branch, the team, an invite that lapsed, all in Activity", async ({
  as,
  person,
  db,
}) => {
  // A week in one journey: two people, a dozen modals.
  test.setTimeout(240_000);
  const staff = await as("admin@driverush.test");
  const ownerEmail = freshEmail("week-owner");
  const since = Date.now();
  const name = `Persona Week ${Date.now().toString(36)}`;
  await say(
    staff,
    "DriveRush staff",
    "Creates a school in the console for an owner, by email",
  );
  const id = await createSchool(staff, {
    name,
    slug: slugFor("week"),
    ownerEmail,
  });
  const base = `/school/${id}`;

  const owner = await person();
  await say(owner, "Owner", "Opens the hand-over email and makes an account");
  await owner.goto(
    linkIn(
      await latestEmail(
        ownerEmail,
        new RegExp(`Run ${name} on DriveRush`),
        since,
      ),
    ),
  );
  await signUp(owner, ownerEmail, undefined, { name: "Week Owner" });
  await acceptMemberInvite(owner, name);
  await addBranch(owner, base, "Thika Road");

  // ── The bank: turned down, then sent again and approved ─────────────
  await say(owner, "Owner", "Sends the school's bank for DriveRush to check");
  await sendBank(owner, base, "Wrong Name Ltd");
  await say(
    staff,
    "DriveRush staff",
    "Calls the school: the account name is not theirs, so turns it down, saying why",
  );
  await staff.goto(`/console/schools/${id}/payments`);
  await staff.getByRole("link", { name: "Turn it down" }).click();
  const review = staff.getByRole("dialog");
  await review
    .getByLabel("Why?")
    .fill(
      "The account name is not the school's. Send the school's own account.",
    );
  await review.getByRole("button", { name: "Turn it down" }).click();
  await expect(staff.getByText(/Bank turned down/)).toBeVisible();

  await say(owner, "Owner", "Reads why on the Passes page, and in an email");
  await latestEmail(
    ownerEmail,
    new RegExp(`${name}: we could not approve that bank`),
    since,
  );
  await owner.goto(`${base}/passes`);
  await expect(
    owner.getByText("DriveRush could not approve your last bank"),
  ).toBeVisible();
  await expect(
    owner.getByText(/The account name is not the school's/),
  ).toBeVisible();

  await say(owner, "Owner", "Sends the school's own account this time");
  await sendBank(owner, base, `${name} Ltd`);
  await say(staff, "DriveRush staff", "Checks it with the school and approves");
  await staff.goto(`/console/schools/${id}/payments`);
  await staff.getByRole("link", { name: "Approve this bank" }).click();
  await staff
    .getByRole("dialog")
    .getByRole("button", { name: "Approve" })
    .click();
  await expect(staff.getByText(/Bank approved/)).toBeVisible();
  await latestEmail(
    ownerEmail,
    new RegExp(`${name} can take payments now`),
    since,
  );

  // ── The price: never below the floor ────────────────────────────────
  await say(
    owner,
    "Owner",
    "Tries KES 99 for a pass: below the KES 100 floor, so it is refused",
  );
  await owner.goto(`${base}/passes/price`);
  const price = owner.getByRole("dialog");
  const box = price.getByLabel("Price for your learners (KES)");
  await expect(price.getByText(/At least KES/)).toBeVisible();
  await box.fill("99");
  await price.getByRole("button", { name: "Save price" }).click();
  await expect(owner.getByText(/Price saved/)).toHaveCount(0);
  const { data: before } = await db
    .from("school_payment_settings")
    .select("price_kes")
    .eq("school_id", id)
    .single();
  expect(before?.price_kes).not.toBe(99);

  await say(owner, "Owner", "Sets KES 950, and sees what they earn of it");
  await box.fill("950");
  await expect(price.getByText(/You earn KES/)).toBeVisible();
  await price.getByRole("button", { name: "Save price" }).click();
  await expect(owner.getByText(/Price saved/)).toBeVisible();

  // ── A branch renamed ────────────────────────────────────────────────
  await say(owner, "Owner", "Renames a branch to the name on its sign");
  await owner.goto(`${base}/branches`);
  await owner
    .getByRole("link", { name: /Edit.*Thika Road|Thika Road/ })
    .first()
    .click();
  const edit = owner.getByRole("dialog");
  await edit.getByLabel("Branch name").fill("Thika Road Mall");
  await edit.getByRole("button", { name: "Save branch" }).click();
  await expect(owner.getByText("Branch saved.")).toBeVisible();
  await expect(owner.getByText("Thika Road Mall").first()).toBeVisible();

  // ── The team: an invite withdrawn ───────────────────────────────────
  const adminEmail = freshEmail("week-admin");
  await say(
    owner,
    "Owner",
    "Invites an admin, then thinks better of it and withdraws the invite",
  );
  await addAdmin(owner, base, adminEmail, ["Thika Road Mall"]);
  await owner.goto(`${base}/team`);
  await owner
    .getByRole("row")
    .filter({ hasText: adminEmail })
    .getByRole("link", { name: "Withdraw" })
    .click();
  await owner
    .getByRole("dialog")
    .getByRole("button", { name: "Withdraw" })
    .click();
  await expect(owner.getByText("Invite withdrawn.")).toBeVisible();
  await owner.goto(`${base}/invites?vq=${encodeURIComponent(adminEmail)}`);
  const withdrawn = owner.getByRole("listitem").filter({ hasText: adminEmail });
  await expect(withdrawn.getByText("Withdrawn", { exact: true })).toBeVisible();
  await expect(withdrawn.getByText("Admin", { exact: true })).toBeVisible();

  // ── The deal: accepted, so the school takes new students ──────────
  await say(owner, "Owner", "Reads the deal on Agreement and taps I accept");
  await owner.goto(`${base}/agreement`);
  await owner.getByRole("button", { name: "I accept" }).click();
  await expect(
    owner.getByText("Accepted. You can add and take new students."),
  ).toBeVisible();

  // ── A student's invite lapses, and goes again ──────────────────────
  const studentEmail = freshEmail("week-student");
  await say(owner, "Owner", "Adds a student; the invite is open 7 days");
  await addStudent(owner, base, studentEmail, "Thika Road Mall");
  await say(owner, "Time", "Eight days pass: the student never opened it");
  const eightDaysAgo = new Date(Date.now() - 8 * 86_400_000).toISOString();
  const lapsed = await db
    .from("school_student_links")
    .update({
      last_sent_at: eightDaysAgo,
      expires_at: new Date(Date.now() - 86_400_000).toISOString(),
    })
    .eq("email", studentEmail)
    .eq("school_id", id);
  expect(lapsed.error).toBeNull();

  await say(
    owner,
    "Owner",
    "Sees it Expired on Invites, and sends it again: open 7 more days",
  );
  await owner.goto(`${base}/invites?vq=${encodeURIComponent(studentEmail)}`);
  const invite = owner.getByRole("listitem").filter({ hasText: studentEmail });
  await expect(invite.getByText("Expired", { exact: true })).toBeVisible();
  const resent = Date.now();
  await invite.getByRole("button", { name: "Send again" }).click();
  await expect(invite.getByText("Waiting", { exact: true })).toBeVisible();
  await expect(invite.getByText(/Expires in 7 days/)).toBeVisible();
  await latestEmail(studentEmail, /added you/, resent);

  // ── Activity: the week, in the school's own words ──────────────────
  await say(
    owner,
    "Owner",
    "Reads the week on Activity: who did what, newest first",
  );
  await owner.goto(`${base}/activity`);
  for (const line of [
    /sent a bank for DriveRush to check/,
    /did not approve the bank/,
    /approved the school's bank/,
    /set the pass price to KES 950/,
    /changed Thika Road Mall|changed Thika Road/,
    /invited .* to the team/,
    /withdrew .*invite to the team/,
    /added .*week-student/,
    /emailed .*invite again/,
  ]) {
    await expect(owner.getByText(line).first()).toBeVisible();
  }
});
