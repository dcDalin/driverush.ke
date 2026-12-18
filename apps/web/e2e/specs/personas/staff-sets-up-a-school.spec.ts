/**
 * DriveRush staff, from a new staff member to a school handed over:
 * su makes a new account staff; that admin creates a school with no owner,
 * gives it a branch and an admin (held: nobody is emailed during set-up),
 * cannot make it live by its status, and hands it over: only then are the
 * owner and the admin emailed.
 */
import { freshEmail, signUp } from "../../support/flows";
import { emailsTo, latestEmail } from "../../support/mail";
import { expect, test } from "../../support/personas";
import {
  addAdmin,
  addBranch,
  createSchool,
  slugFor,
} from "../../support/school-flows";
import { say } from "../../support/teach";

test("su makes a new staff member, who sets a school up and hands it over", async ({
  as,
  person,
}) => {
  // A new person signs up, and su gives them the admin role.
  const staffEmail = freshEmail("staff");
  const newcomer = await person();
  await say(newcomer, "Learner", "A new team member makes an ordinary account");
  await newcomer.goto("/guides");
  await signUp(newcomer, staffEmail);
  await newcomer.context().close();

  const su = await as("su@driverush.test");
  await say(su, "DriveRush su", "Gives them the DriveRush admin role");
  await su.goto("/console/staff/grant");
  const grant = su.getByRole("dialog");
  await grant.getByLabel("Email").fill(staffEmail);
  await grant.getByRole("button", { name: /Add staff|Grant/ }).click();
  await expect(su.getByText("Role granted.")).toBeVisible();

  // They work as DriveRush admin from now on.
  const staff = await as(staffEmail);
  await say(
    staff,
    "DriveRush staff",
    "Works as DriveRush admin from now on: sets a school up",
  );
  await staff.goto("/console");
  await expect(staff.getByRole("heading", { name: "Overview" })).toBeVisible();

  const slug = slugFor("setup");
  const id = await createSchool(staff, { name: "Persona Set Up School", slug });
  const base = `/console/schools/${id}`;
  await addBranch(staff, base, "Upper Hill");

  const adminEmail = freshEmail("held-admin");
  const since = Date.now();
  await addAdmin(staff, base, adminEmail, ["Upper Hill"]);
  // Held: nobody hears about a school while it is set up.
  await say(
    staff,
    "DriveRush staff",
    "Nobody is emailed while the school is being set up",
  );
  expect(await emailsTo(adminEmail, since)).toHaveLength(0);

  // A school leaves set-up only by its hand-over, not its status.
  await say(
    staff,
    "DriveRush staff",
    "Hands the school over: only the hand-over takes it out of set-up",
  );
  await staff.goto(`${base}/status`);
  const status = staff.getByRole("dialog");
  await expect(status.getByText("Hand it over to make it live")).toBeVisible();
  await expect(
    status.getByRole("button", { name: "Save status" }),
  ).toBeDisabled();
  await status.getByRole("link", { name: "Cancel" }).click();

  const ownerEmail = freshEmail("owner");
  await staff.goto(`${base}/hand-over`);
  const handOver = staff.getByRole("dialog", { name: /Hand over/ });
  await handOver.getByLabel("Owner's email").fill(ownerEmail);
  await handOver.getByRole("button", { name: "Hand over and go live" }).click();
  await expect(staff.getByText(/Handed over/)).toBeVisible();

  // Now both are emailed: the owner with what is done and left.
  await say(
    staff,
    "Owner",
    "Is emailed now, with what DriveRush did and what is left for them",
  );
  const toOwner = await latestEmail(
    ownerEmail,
    /Run Persona Set Up School on DriveRush/,
    since,
  );
  expect(toOwner.text).toContain("1 branch");
  await latestEmail(
    adminEmail,
    /Persona Set Up School invites you to be an admin/,
    since,
  );
});
