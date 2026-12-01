/**
 * One person, two schools (owner, 2026-11-30: admins work for more than one
 * school; joining is an invite they accept):
 *
 *   - Heltz's owner invites a new admin; they sign up from the email and
 *     accept on /school;
 *   - Top Gear's owner invites the same person: their notifications say so, and
 *     /school shows the invitation first; they accept;
 *   - the school switcher in the dashboard's top bar takes them between the
 *     two, and each school's students stay its own;
 *   - someone else says no to Top Gear: its owner's team page says
 *     "Declined", and nobody joined.
 */
import { freshEmail, signUp } from "../../support/flows";
import { latestEmail, linkIn } from "../../support/mail";
import { expect, schoolId, test } from "../../support/personas";
import { acceptMemberInvite, addAdmin } from "../../support/school-flows";
import { say } from "../../support/teach";

test("an admin of two schools accepts both, switches between them, and another says no", async ({
  as,
  person,
}) => {
  const heltz = await schoolId("heltz");
  const topgear = await schoolId("topgear");

  // ── Heltz first ────────────────────────────────────────────────────────
  const heltzOwner = await as("owner@heltz.test");
  await say(heltzOwner, "Owner", "Heltz's owner invites a new admin");
  const email = freshEmail("two-schools");
  const since = Date.now();
  await addAdmin(heltzOwner, `/school/${heltz}`, email, ["Westlands"]);
  const invite = await latestEmail(
    email,
    /Heltz Driving Academy invites you/,
    since,
  );

  const admin = await person();
  await admin.goto(linkIn(invite));
  await signUp(admin, email);
  await say(
    admin,
    "Branch admin",
    "Signs up from the email, then accepts on /school",
  );
  await acceptMemberInvite(admin, "Heltz Driving Academy");
  await expect(admin).toHaveURL(new RegExp(`/school/${heltz}`));

  // ── Then Top Gear ──────────────────────────────────────────────────────
  const topgearOwner = await as("owner@topgear.test");
  await say(
    topgearOwner,
    "Owner",
    "Top Gear's owner invites the same person for Thika Road",
  );
  await addAdmin(topgearOwner, `/school/${topgear}`, email, ["Thika Road"]);

  // The dashboard's bell counts Heltz's own; their notifications page has
  // everything, the invitation too.
  await say(
    admin,
    "Branch admin",
    "Their notifications say Top Gear invites them",
  );
  await admin.goto("/account/notifications");
  await expect(
    admin.getByText("Top Gear Driving School invites you"),
  ).toBeVisible();

  await acceptMemberInvite(admin, "Top Gear Driving School");
  await expect(admin).toHaveURL(new RegExp(`/school/${topgear}`));

  // ── The switcher ───────────────────────────────────────────────────────
  await say(
    admin,
    "Branch admin",
    "Switches schools from the top bar; each school's students stay its own",
  );
  await admin.goto(`/school/${topgear}/students?tab=manage`);
  await expect(admin.getByText("chebet@learner.test")).toBeVisible();
  await expect(admin.getByText("amina@learner.test")).toHaveCount(0);
  await admin
    .getByRole("button", { name: "Top Gear Driving School: switch school" })
    .click();
  await admin.getByRole("menuitem", { name: /Heltz Driving Academy/ }).click();
  await expect(admin).toHaveURL(new RegExp(`/school/${heltz}`));
  await admin.goto(`/school/${heltz}/students?tab=manage`);
  await expect(admin.getByText("amina@learner.test")).toBeVisible();
  await expect(admin.getByText("fatma@learner.test")).toHaveCount(0);

  // ── Someone else says no ───────────────────────────────────────────────
  await say(
    topgearOwner,
    "Owner",
    "Invites one more admin, who says no: the team page says so",
  );
  const other = freshEmail("says-no");
  const asked = Date.now();
  await addAdmin(topgearOwner, `/school/${topgear}`, other, ["Thika Road"]);
  const theirs = await latestEmail(
    other,
    /Top Gear Driving School invites you/,
    asked,
  );
  const declining = await person();
  await declining.goto(linkIn(theirs));
  await signUp(declining, other);
  await declining.goto("/school");
  await declining.getByRole("button", { name: "Decline" }).click();
  await expect(declining.getByText(/Declined/)).toBeVisible();

  await topgearOwner.goto(`/school/${topgear}/team`);
  await expect(topgearOwner.getByText(other)).toBeVisible();
  await expect(
    topgearOwner.getByText("Declined").filter({ visible: true }).first(),
  ).toBeVisible();
});
