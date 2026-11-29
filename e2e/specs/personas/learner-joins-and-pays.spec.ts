/**
 * Learners, and the money that follows them:
 *
 *   - someone with an account says yes to a school before it sees them;
 *   - two schools add someone before they sign up: they choose, then leave;
 *   - a learner pays the school's price on (fake) Paystack: the pass opens
 *     level 17, the owner's Money page shows the sale and both fees, the
 *     console's books balance, and a payout reaches both ledgers;
 *   - DriveRush su refunds one of DriveRush's own passes: it ends, and the
 *     books post it. A pass bought through a school has no Refund.
 */
import type { Page } from "@playwright/test";

import { freshEmail, signUp } from "../../support/flows";
import {
  expect,
  payout,
  runNightly,
  schoolId,
  test,
} from "../../support/personas";
import { addStudent } from "../../support/school-flows";

/** On Paystack's (fake) page, pay; back on /pass/done. */
async function payOnPaystack(page: Page) {
  await expect(
    page.getByRole("heading", { name: "Fake Paystack" }),
  ).toBeVisible();
  await page.getByRole("button", { name: /^Pay KES/ }).click();
  await expect(
    page.getByRole("heading", { name: "You have the full course" }),
  ).toBeVisible();
}

test.describe.configure({ mode: "serial" });

test("an existing learner says yes, pays the school's price, and the books follow", async ({
  as,
  browser,
  baseURL,
  db,
}) => {
  const heltz = await schoolId("heltz");
  const base = `/school/${heltz}`;
  const email = freshEmail("existing");
  const learner = await (await browser.newContext({ baseURL })).newPage();
  await learner.goto("/guides");
  await signUp(learner, email);

  // Level 17 needs a pass.
  await learner.goto("/model-town-board/play?level=watch-first-exit");
  await expect(
    learner.getByRole("heading", { name: "Level 17 needs a pass" }),
  ).toBeVisible();

  const owner = await as("owner@heltz.test");
  await addStudent(owner, base, email, "Nairobi CBD");
  // Waiting for them: no account shown, no progress shared yet.
  const { data: link } = await db
    .from("school_student_links")
    .select("status, user_id")
    .eq("email", email)
    .single();
  expect(link).toEqual({ status: "pending", user_id: null });

  await learner.goto("/account/schools");
  await expect(
    learner.getByText(/Heltz Driving Academy.*added you/),
  ).toBeVisible();
  await learner.getByRole("button", { name: "Join" }).click();
  // The lasting state, not the toast (it fades).
  await expect(learner.getByText(/With Heltz Driving Academy/)).toBeVisible();

  // They pay Heltz's price: KES 700.
  await learner.goto("/pass");
  await learner.getByRole("button", { name: "Pay KES 700" }).click();
  await payOnPaystack(learner);
  await learner.goto("/model-town-board/play?level=watch-first-exit");
  await expect(
    learner.getByRole("heading", { name: "Level 17 needs a pass" }),
  ).toHaveCount(0);

  // The owner's statement: 700 paid, DriveRush 300, Paystack's fee, the rest theirs.
  await owner.goto(`${base}/money`);
  const sale = owner.getByRole("row").filter({ hasText: email });
  await expect(sale).toContainText("KES 700");
  await expect(sale).toContainText("KES 300 + KES 10.50");
  await expect(sale).toContainText("KES 389.50");

  // DriveRush's books: the sale, and debits equal credits.
  const su = await as("su@driverush.test");
  await su.goto("/console/finance/journal?kind=sale");
  await expect(
    su
      .getByText(/Platform fee on a Heltz Driving Academy pass, KES 300/)
      .first(),
  ).toBeVisible();
  await su.goto("/console/finance/statements");
  await expect(su.getByText("Debits equal credits")).toBeVisible();

  // Paystack pays out; the nightly job brings it into both books.
  await payout();
  const night = await runNightly();
  expect(night.ok).toBe(true);
  await owner.goto(`${base}/money`);
  await expect(
    owner.getByText(/Paystack paid KES .* to your bank/).first(),
  ).toBeVisible();
  await su.goto("/console/finance/payouts");
  await expect(su.getByText("Matches its sales").first()).toBeVisible();
  await su.goto("/console/finance/statements");
  await expect(su.getByText("Debits equal credits")).toBeVisible();
});

test("someone two schools added chooses one, then leaves it", async ({
  as,
  browser,
  baseURL,
}) => {
  const email = freshEmail("chooser");
  await addStudent(
    await as("owner@heltz.test"),
    `/school/${await schoolId("heltz")}`,
    email,
    "Westlands",
  );
  await addStudent(
    await as("owner@topgear.test"),
    `/school/${await schoolId("topgear")}`,
    email,
  );

  const learner = await (await browser.newContext({ baseURL })).newPage();
  await learner.goto("/account/schools");
  await signUp(learner, email);
  await learner.goto("/account/schools");
  // Two waiting: neither starts on its own.
  await expect(learner.getByRole("button", { name: "Join" })).toHaveCount(2);
  await learner
    .locator("div", { hasText: /^Top Gear Driving School/ })
    .getByRole("button", { name: "Join" })
    .first()
    .click();
  await expect(learner.getByText(/With Top Gear Driving School/)).toBeVisible();

  await learner.getByRole("button", { name: "Leave this school" }).click();
  await learner
    .getByRole("alertdialog")
    .getByRole("button", { name: "Leave the school" })
    .click();
  // The lasting state: no school this month; Heltz's invite still waits.
  await expect(
    learner.getByRole("button", { name: "Leave this school" }),
  ).toHaveCount(0);
  await expect(
    learner.getByText(/Heltz Driving Academy.*added you/),
  ).toBeVisible();
  await expect(learner.getByText(/With Top Gear Driving School/)).toHaveCount(
    0,
  );
});

test("su refunds DriveRush's own pass; a school pass has no refund", async ({
  as,
  browser,
  baseURL,
}) => {
  const email = freshEmail("own-pass");
  const learner = await (await browser.newContext({ baseURL })).newPage();
  await learner.goto("/guides");
  await signUp(learner, email);
  await learner.goto("/pass");
  await learner.getByRole("button", { name: "Pay KES 1,000" }).click();
  await payOnPaystack(learner);

  const su = await as("su@driverush.test");
  await su.goto(`/console/payments?pq=${encodeURIComponent(email)}`);
  await su.getByRole("link", { name: "Refund" }).click();
  await su.getByRole("dialog").getByRole("button", { name: "Refund" }).click();
  await expect(su.getByText(/Refund asked of Paystack/)).toBeVisible();

  // Paystack's webhook (checked with Paystack) ends the pass and posts it.
  await learner.goto("/model-town-board/play?level=watch-first-exit");
  await expect(
    learner.getByRole("heading", { name: "Level 17 needs a pass" }),
  ).toBeVisible();
  await su.goto("/console/finance/journal?kind=refund");
  await expect(su.getByText(/Pass refunded, KES 1000/).first()).toBeVisible();

  // A payment through a school opens the school, never a refund.
  await su.goto("/console/payments?pq=heltz");
  await expect(su.getByRole("link", { name: "Refund" })).toHaveCount(0);
});
