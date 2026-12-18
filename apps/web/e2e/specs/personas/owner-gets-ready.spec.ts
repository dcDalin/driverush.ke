/**
 * A school's owner, from the hand-over email to a school that is public
 * and takes payments: they sign up from the email, follow "Get your school
 * ready" (profile, logo, branches, an admin), send their bank; DriveRush
 * staff approve it in the console while the owner's page is open; the
 * owner checks their price; the school is on the public list.
 */
import { freshEmail, signUp } from "../../support/flows";
import { latestEmail, linkIn } from "../../support/mail";
import { expect, test } from "../../support/personas";
import {
  acceptMemberInvite,
  addAdmin,
  addBranch,
  createSchool,
  logoPng,
  sendBank,
  slugFor,
} from "../../support/school-flows";
import { say } from "../../support/teach";

test("an owner takes a school from the hand-over to taking payments", async ({
  as,
  person,
  db,
}) => {
  const staff = await as("admin@driverush.test");
  await say(
    staff,
    "DriveRush staff",
    "Creates a new school in the console and names its owner by email",
  );
  const ownerEmail = freshEmail("ready-owner");
  const since = Date.now();
  const name = `Persona Ready ${Date.now().toString(36)}`;
  const id = await createSchool(staff, {
    name,
    slug: slugFor("ready"),
    ownerEmail,
  });

  // The hand-over email's button leads to /school; they sign up there.
  await say(
    staff,
    "Owner",
    "Gets the hand-over email, opens its button and makes an account",
  );
  const mail = await latestEmail(
    ownerEmail,
    new RegExp(`Run ${name} on DriveRush`),
    since,
  );
  const owner = await person();
  await owner.goto(linkIn(mail));
  await signUp(owner, ownerEmail);
  // Signing up joins nothing by itself (owner, 2026-11-30): one tap to accept.
  await acceptMemberInvite(owner, name);
  await expect(owner.getByRole("heading", { name })).toBeVisible();
  await expect(owner.getByText("Get your school ready")).toBeVisible();
  await say(
    owner,
    "Owner",
    "Sees their school, with a checklist: Get your school ready",
  );
  const base = `/school/${id}`;

  // The profile and the logo.
  await say(owner, "Owner", "Writes the school's tagline and uploads its logo");
  await owner.goto(`${base}/profile/edit`);
  const profile = owner.getByRole("dialog");
  await profile.getByLabel("Tagline").fill("Learn the board, pass the test.");
  await profile.getByRole("button", { name: "Save profile" }).click();
  await expect(owner.getByText(/Profile saved/)).toBeVisible();
  await owner.goto(`${base}/profile/logo/logo`);
  await owner
    .getByRole("dialog")
    .getByLabel("Logo", { exact: true })
    .setInputFiles({
      name: "logo.png",
      mimeType: "image/png",
      buffer: await logoPng(),
    });
  await owner
    .getByRole("dialog")
    .getByRole("button", { name: "Upload" })
    .click();
  await expect(owner.getByText("Logo saved.")).toBeVisible();

  // Two branches; one closes again.
  await say(owner, "Owner", "Adds two branches, then closes one of them");
  await addBranch(owner, base, "Ngong Road");
  await addBranch(owner, base, "Kitengela", "Kajiado");
  await owner.goto(`${base}/branches`);
  await owner
    .getByRole("link", { name: /Edit.*Kitengela|Kitengela/ })
    .first()
    .click();
  const edit = owner.getByRole("dialog");
  await edit.getByLabel("Open").click();
  await edit.getByRole("button", { name: "Save branch" }).click();
  await expect(owner.getByText("Branch saved.")).toBeVisible();

  // An admin for Ngong Road: emailed at once (the school is live).
  await say(
    owner,
    "Owner",
    "Adds a branch admin for Ngong Road; they are emailed at once",
  );
  const adminEmail = freshEmail("ready-admin");
  await addAdmin(owner, base, adminEmail, ["Ngong Road"]);
  await latestEmail(
    adminEmail,
    new RegExp(`${name} invites you to be an admin`),
    since,
  );

  // The bank; staff check it with the school, then approve it.
  await say(
    owner,
    "Owner",
    "Sends the school's bank so learners' payments can reach it",
  );
  await sendBank(owner, base, "Persona Ready Ltd");
  await owner.goto(`${base}/passes`);
  await expect(owner.getByText("DriveRush is checking").first()).toBeVisible();
  await say(
    staff,
    "DriveRush staff",
    "Checks the bank with the school, then approves it in the console",
  );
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
  // The owner's page updates by itself (realtime), no reload.
  await say(
    owner,
    "Owner",
    "Sees the approval arrive on their open page, without reloading",
  );
  await expect(owner.getByText(/Change bank/)).toBeVisible({ timeout: 30_000 });

  // The price: shown on the checklist, changed in its modal.
  await say(owner, "Owner", "Sets the pass price learners pay: KES 900");
  await owner.goto(`${base}/passes/price`);
  const price = owner.getByRole("dialog");
  await price.getByLabel("Price for your learners (KES)").fill("900");
  await price.getByRole("button", { name: "Save price" }).click();
  await expect(owner.getByText(/Price saved/)).toBeVisible();

  // Ready: logo, tagline, an open branch. It is public: in the list the
  // site and the board read (served from a few minutes' cache).
  await say(
    owner,
    "Owner",
    "The school is ready: public on the site and on the board",
  );
  const { data: listed } = await db.rpc("board_schools");
  const schools = (listed ?? []) as { name: string }[];
  expect(schools.map((s) => s.name)).toContain(name);
});
