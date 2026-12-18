/**
 * A school's deal with DriveRush (owner, 2026-12-03; a percentage since
 * 2026-12-06): the percentage of each pass a learner buys through the school
 * that DriveRush keeps, set by staff for a term.
 *
 *   - su creates a school with a cut of 20% for 6 months and hands it
 *     over; the new owner is emailed the agreement (the DealNotice, the PDF
 *     attached), signs up, reads it on the Agreement page and says so;
 *     staff change the deal; the owner is emailed again and the page lists
 *     both deals.
 *   - a learner joins Top Gear (its deal: 20%) by paying its KES 600 on
 *     Paystack (the stand-in); the owner's statement shows DriveRush's
 *     KES 120, as the deal says. DriveRush's own pass is KES 1,200.
 */
import { freshEmail, open, signUp } from "../../support/flows";
import { latestEmail, linkIn } from "../../support/mail";
import { expect, schoolId, test } from "../../support/personas";
import {
  acceptMemberInvite,
  addStudent,
  payOnPaystack,
  slugFor,
} from "../../support/school-flows";
import { say } from "../../support/teach";

test("staff set a school's deal, the owner accepts it, and a new deal follows", async ({
  as,
  person,
}) => {
  const su = await as("su@driverush.test");
  const name = `Persona Deal ${Date.now().toString(36)}`;
  const since = Date.now();
  await say(
    su,
    "DriveRush su",
    "Creates a school: DriveRush keeps 20% of each pass, for 6 months",
  );
  await open(su, "/console/schools/new");
  const create = su.getByRole("dialog");
  await create.getByLabel("School name").fill(name);
  await create.getByLabel("Short name (for links)").fill(slugFor("deal"));
  await create.getByLabel("DriveRush keeps (% of each pass)").fill("20");
  await create.getByLabel("For (months)").fill("6");
  await create.getByRole("button", { name: "Create school" }).click();
  await expect(su.getByRole("heading", { name })).toBeVisible();
  const id = su.url().match(/schools\/([0-9a-f-]{36})/)?.[1];
  if (!id) throw new Error("No school id in the address");

  await say(
    su,
    "DriveRush su",
    "Hands it over to its owner: the hand-over email and the agreement go out",
  );
  const ownerEmail = freshEmail("deal-owner");
  await open(su, `/console/schools/${id}/hand-over`);
  const handOver = su.getByRole("dialog", { name: /Hand over/ });
  await handOver.getByLabel("Owner's email").fill(ownerEmail);
  await handOver.getByRole("button", { name: "Hand over and go live" }).click();
  await expect(su.getByText(/Handed over/)).toBeVisible();

  const notice = await latestEmail(
    ownerEmail,
    /Your agreement with DriveRush: 20% of each pass/,
    since,
  );
  expect(notice.text).toContain(
    `DriveRush keeps 20% of the price of each pass`,
  );
  expect(notice.attachments).toEqual([
    expect.objectContaining({
      name: expect.stringMatching(/-driverush-deal-\d{4}-\d{2}-\d{2}\.pdf$/),
      type: "application/pdf",
    }),
  ]);

  await say(
    su,
    "Owner",
    "Signs up from the hand-over email and accepts the school",
  );
  const invite = await latestEmail(
    ownerEmail,
    new RegExp(`Run ${name} on DriveRush`),
    since,
  );
  const owner = await person();
  await open(owner, linkIn(invite));
  await signUp(owner, ownerEmail);
  await acceptMemberInvite(owner, name);

  await say(
    owner,
    "Owner",
    "Opens Agreement: the deal in plain words, then taps I accept",
  );
  await open(owner, `/school/${id}/agreement`);
  await expect(
    owner.getByText(`${name} and DriveRush: the pass deal`),
  ).toBeVisible();
  await expect(
    owner.getByText(
      `DriveRush keeps 20% of the price of each pass a student buys through ${name}.`,
    ),
  ).toBeVisible();
  await expect(owner.getByRole("link", { name: "Download PDF" })).toBeVisible();
  // Until they accept, the school takes no new students (owner, 2026-12-11).
  await expect(owner.getByTestId("deal-to-accept")).toBeVisible();
  await owner.getByRole("button", { name: "I accept" }).click();
  await expect(
    owner.getByText("Accepted. You can add and take new students."),
  ).toBeVisible();
  await expect(owner.getByText(/You accepted it on/)).toBeVisible();
  await expect(owner.getByTestId("deal-to-accept")).toBeHidden();

  await say(
    su,
    "DriveRush su",
    "Sees that the owner accepted it, then sets a new deal: 15% for 12 months",
  );
  const changed = Date.now();
  await open(su, `/console/schools/${id}/payments/deal`);
  const deal = su.getByRole("dialog");
  await deal.getByLabel("DriveRush keeps (% of each pass)").fill("15");
  await deal.getByLabel("For (months)").fill("12");
  await deal
    .getByLabel("Note for the school (optional)")
    .fill("Launch partner rate.");
  await deal.getByRole("button", { name: "Save the new deal" }).click();
  await expect(
    su.getByText("Deal saved. The owner is emailed the agreement."),
  ).toBeVisible();

  await say(
    owner,
    "Owner",
    "Is emailed the new deal, reads both on the Agreement page, and accepts",
  );
  const second = await latestEmail(
    ownerEmail,
    /Your deal with DriveRush changes: 15% of each pass/,
    changed,
  );
  expect(second.text).toContain("Launch partner rate.");
  expect(second.attachments).toHaveLength(1);
  await open(owner, `/school/${id}/agreement`);
  await expect(
    owner.getByText(
      `DriveRush keeps 15% of the price of each pass a student buys through ${name}.`,
    ),
  ).toBeVisible();
  const history = owner.getByRole("table");
  await expect(history.getByRole("row")).toHaveCount(3);
  await expect(history).toContainText("20%");
  await expect(history).toContainText("15%");
  await expect(owner.getByTestId("deal-to-accept")).toBeVisible();
  await owner.getByRole("button", { name: "I accept" }).click();
  await expect(owner.getByTestId("deal-to-accept")).toBeHidden();
});

test("a learner pays a school's price and DriveRush keeps the school's deal", async ({
  as,
  person,
}) => {
  const topgear = await schoolId("topgear");
  const base = `/school/${topgear}`;
  const email = freshEmail("deal-learner");
  const learner = await person();
  await open(learner, "/pass");
  await say(
    learner,
    "Learner",
    "Makes an account: DriveRush's own pass is KES 1,200 for a month",
  );
  await signUp(learner, email);
  await open(learner, "/pass");
  await expect(
    learner.getByRole("button", { name: "Pay KES 1,200" }),
  ).toBeVisible();

  const owner = await as("owner@topgear.test");
  await say(owner, "Owner", "Top Gear adds them as a student: an invite");
  await addStudent(owner, base, email);

  await say(
    learner,
    "Learner",
    "Joins Top Gear by paying its price, KES 600, on Paystack",
  );
  await open(learner, "/account/schools");
  await learner.getByRole("link", { name: "Join" }).click();
  await learner.getByRole("button", { name: "Pay KES 600" }).click();
  await payOnPaystack(learner);

  await say(
    owner,
    "Owner",
    "The statement: KES 600 paid, DriveRush's 20% (KES 120) as the deal says, the rest theirs",
  );
  await open(owner, `${base}/money`);
  // The statement lists each entry (`routes/school/money.tsx`).
  const sale = owner.getByRole("listitem").filter({ hasText: email });
  await expect(sale).toContainText("Learner paid KES 600");
  await expect(sale).toContainText("DriveRush 20% KES 120");
  await expect(sale).toContainText("Paystack fee KES 9");
  await expect(sale).toContainText("Yours KES 471");
});
