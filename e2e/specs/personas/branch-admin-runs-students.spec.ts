/**
 * A branch admin, from their invite to leaving: Heltz's owner adds a new
 * admin for Westlands; they sign up from the email, accept, and see every branch
 * (Westlands is only their default: owner, 2026-11-30); add a student to
 * their branch and one to another, then a class at once; release a student
 * who paid to join from the invite (they are told), email an invite again,
 * withdraw one; read the team but change nothing there; are kept out of the
 * bank and other schools; then leave the school.
 */
import { freshEmail, signUp } from "../../support/flows";
import { latestEmail, linkIn } from "../../support/mail";
import { expect, schoolId, test } from "../../support/personas";
import {
  acceptMemberInvite,
  addAdmin,
  addStudent,
  payOnPaystack,
} from "../../support/school-flows";
import { say } from "../../support/teach";

test("a branch admin joins, runs their students and leaves", async ({
  as,
  person,
  db,
}) => {
  // Two people, a sign-up with its code, a payment and six emails: on a
  // phone it runs past the default 90 seconds.
  test.setTimeout(180_000);
  const heltz = await schoolId("heltz");
  const topgear = await schoolId("topgear");
  const base = `/school/${heltz}`;
  const owner = await as("owner@heltz.test");
  await say(
    owner,
    "Owner",
    "Adds a branch admin for Westlands; they are emailed an invite",
  );
  const adminEmail = freshEmail("westlands-admin");
  const since = Date.now();
  await addAdmin(owner, base, adminEmail, ["Westlands"]);
  const invite = await latestEmail(
    adminEmail,
    /Heltz Driving Academy invites you to be an admin/,
    since,
  );

  // Signing up joins nothing by itself (owner, 2026-11-30): they accept.
  const admin = await person();
  await admin.goto(linkIn(invite));
  await signUp(admin, adminEmail);
  await acceptMemberInvite(admin, "Heltz Driving Academy");
  await admin.goto("/school");
  // On a phone the side menu is behind its button.
  const opener = admin.getByRole("button", { name: "Open the menu" });
  if (await opener.isVisible()) await opener.click();
  const menu = admin.getByRole("navigation", { name: "School" });
  // They read the team and the branches; the money stays the owner's.
  await expect(menu.getByRole("link", { name: "Team" })).toBeVisible();
  await expect(menu.getByRole("link", { name: "Money" })).toHaveCount(0);
  if (await opener.isVisible()) await admin.keyboard.press("Escape");

  // Assigned to Westlands, but they run every branch (owner, 2026-11-30).
  await say(
    admin,
    "Branch admin",
    "Assigned to Westlands, but sees every branch's students: CBD's too",
  );
  await admin.goto(`${base}/students?tab=manage`);
  await expect(admin.getByText("brian@learner.test")).toBeVisible();
  await expect(admin.getByText("amina@learner.test")).toBeVisible();

  // One student in their branch, one in another, then a class at once.
  await say(
    admin,
    "Branch admin",
    "Adds a student to Westlands (the default), one to Nairobi CBD, then a whole class from pasted emails",
  );
  const one = freshEmail("one");
  await addStudent(admin, base, one);
  await addStudent(admin, base, freshEmail("cbd"), "Nairobi CBD");
  const a = freshEmail("class-a");
  const b = freshEmail("class-b");
  await admin.goto(`${base}/students/add-many?tab=manage`);
  const many = admin.getByRole("dialog");
  await many.getByLabel("Emails").fill(`${a}\n${b}, not-an-email\n${a}`);
  await expect(many.getByText("2 emails found.")).toBeVisible();
  await many.getByRole("button", { name: "Invite 2 students" }).click();
  await expect(many.getByText(a)).toBeVisible();
  await expect(many.getByText("Invited", { exact: true })).toHaveCount(2);
  await many.getByRole("link", { name: "Done" }).click();
  await latestEmail(b, /Heltz Driving Academy added you/, since);

  // Every invite and where it stands (owner, 2026-12-01): waiting, and open
  // for 7 days.
  await say(
    admin,
    "Branch admin",
    "Opens Invites: each one waiting, open for 7 days",
  );
  await admin.goto(`${base}/invites?vq=${encodeURIComponent(a)}`);
  const invited = admin.getByRole("listitem").filter({ hasText: a });
  await expect(invited.getByText("Waiting", { exact: true })).toBeVisible();
  await expect(invited.getByText(/Expires in 7 days/)).toBeVisible();

  // The invite's link is the school's checkout: they sign up and pay; then release them.
  const learner = await person();
  await say(
    learner,
    "Learner",
    "Opens the invite, signs up and pays; then the admin releases them",
  );
  await learner.goto(linkIn(await latestEmail(one, /added you/, since)));
  await signUp(learner, one);
  await learner
    .getByRole("button", { name: /^Pay KES/ })
    .first()
    .click();
  await payOnPaystack(learner);
  await admin.goto(`${base}/students?tab=manage`);
  await admin.reload();
  const row = admin.getByRole("listitem").filter({ hasText: one });
  await expect(row.getByText(/Paid until/)).toBeVisible();
  await row.getByRole("link", { name: "Release" }).click();
  await admin
    .getByRole("dialog")
    .getByRole("button", { name: "Release" })
    .click();
  await expect(admin.getByText(/Student released/)).toBeVisible();
  await latestEmail(one, /Heltz Driving Academy removed you/, since);

  // Email an invite again; withdraw another (they are told).
  // Too soon: an invite goes again only 10 minutes after the last one.
  await say(
    admin,
    "Branch admin",
    "Emails an invite again (too soon at first), and withdraws another",
  );
  const waiting = admin.getByRole("listitem").filter({ hasText: a });
  await waiting.getByRole("button", { name: "Email again" }).click();
  await expect(admin.getByText(/Wait 10 minutes/)).toBeVisible();
  // Time passes (the one step done by hand).
  await say(admin, "Time", "Ten minutes go by");
  await db
    .from("school_student_links")
    .update({ last_sent_at: new Date(Date.now() - 11 * 60_000).toISOString() })
    .eq("email", a);
  await admin.reload();
  await waiting.getByRole("button", { name: "Email again" }).click();
  await expect(admin.getByText(/Sent again/)).toBeVisible();
  await admin
    .getByRole("listitem")
    .filter({ hasText: b })
    .getByRole("link", { name: "Withdraw" })
    .click();
  await admin
    .getByRole("dialog")
    .getByRole("button", { name: "Withdraw" })
    .click();
  await latestEmail(b, /withdrew its DriveRush invite/, since);

  // The team to read, never to change; the bank and another school are not theirs.
  await say(
    admin,
    "Branch admin",
    "Reads the team (nothing to change), then tries the bank and another school: not theirs",
  );
  await admin.goto(`${base}/team`);
  await expect(
    admin.getByRole("heading", { name: "Team", exact: true, level: 1 }),
  ).toBeVisible();
  await expect(admin.getByRole("link", { name: "Add admin" })).toHaveCount(0);
  await expect(
    admin.getByRole("link", { name: "Change branches" }),
  ).toHaveCount(0);
  await admin.goto(`${base}/passes/bank`);
  await expect(
    admin.getByRole("button", { name: "Send to DriveRush" }),
  ).toHaveCount(0);
  await admin.goto(`/school/${topgear}`);
  await expect(
    admin.getByRole("heading", { name: "Not your school" }),
  ).toBeVisible();

  // They leave Heltz.
  await say(admin, "Branch admin", "Leaves the school");
  await admin.goto(base);
  await admin.getByRole("button", { name: "Leave this school" }).click();
  await admin
    .getByRole("alertdialog")
    .getByRole("button", { name: "Leave the school" })
    .click();
  await expect(admin).toHaveURL(/\/school$/);
  await expect(
    admin.getByRole("heading", { name: "No school yet" }),
  ).toBeVisible();
});
