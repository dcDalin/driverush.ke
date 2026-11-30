/**
 * A branch admin, from their invite to leaving: Heltz's owner adds a new
 * admin for Westlands; they sign up from the email and see only their
 * branch; add one student, then a class at once; release a student who
 * paid to join from the invite (they are told), email an invite again,
 * withdraw one; are kept out of the team, the bank and other schools; then
 * leave the school.
 */
import { freshEmail, signUp } from "../../support/flows";
import { latestEmail, linkIn } from "../../support/mail";
import { expect, schoolId, test } from "../../support/personas";
import {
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
    /You are an admin of Heltz/,
    since,
  );

  const admin = await person();
  await admin.goto(linkIn(invite));
  await signUp(admin, adminEmail);
  await admin.goto("/school");
  const menu = admin.getByRole("navigation", { name: "School" });
  await expect(menu.getByRole("link", { name: "Team" })).toHaveCount(0);
  await expect(menu.getByRole("link", { name: "Money" })).toHaveCount(0);

  // Only Westlands: CBD's amina is not theirs.
  await say(
    admin,
    "Branch admin",
    "Sees only their branch's students (Westlands), never CBD's",
  );
  await admin.goto(`${base}/students?tab=manage`);
  await expect(admin.getByText("brian@learner.test")).toBeVisible();
  await expect(admin.getByText("amina@learner.test")).toHaveCount(0);

  // One student, then a class at once.
  await say(
    admin,
    "Branch admin",
    "Adds one student, then a whole class at once from pasted emails",
  );
  const one = freshEmail("one");
  await addStudent(admin, base, one);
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

  // Not theirs: the team, the bank, another school.
  await say(
    admin,
    "Branch admin",
    "Tries the team, the bank and another school: none of it is theirs",
  );
  await admin.goto(`${base}/team`);
  await expect(admin.getByRole("button", { name: "Add admin" })).toHaveCount(0);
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
