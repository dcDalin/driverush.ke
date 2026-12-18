/**
 * Learners, and the money that follows them (owner, 2026-11-30: a learner
 * joins a school by paying its pass):
 *
 *   - someone with an account joins a school from its invite by paying its
 *     price on (fake) Paystack: the pass opens level 15, the board wears the
 *     school's cars, the owner's Money page shows the sale and both fees,
 *     the console's books balance, and a payout reaches both ledgers;
 *   - two schools add someone: they say no to one, join the other, leave;
 *   - a learner with their own pass is told of it, pays a school too, and
 *     switches between the two passes;
 *   - the top bar's brand follows the passes: DriveRush's logo with none or
 *     only their own, the school's logo with one school pass, the pass
 *     switcher with two;
 *   - DriveRush su refunds one of DriveRush's own passes: it ends, and the
 *     books post it. A pass bought through a school has no Refund.
 */
import type { Page } from "@playwright/test";

import { freshEmail, signUp } from "../../support/flows";
import {
  expect,
  payout,
  runPaymentJobs,
  schoolId,
  test,
} from "../../support/personas";
import { addStudent, payOnPaystack } from "../../support/school-flows";
import { say } from "../../support/teach";

/** The top bar's brand slot: DriveRush's logo, a school's, or the switcher. */
const topBarBrand = (page: Page) =>
  page.getByRole("banner").locator("[data-nav-brand]");

test.describe.configure({ mode: "serial" });

test("an existing learner joins by paying the school's price, and the books follow", async ({
  as,
  person,
  db,
}) => {
  // The longest journey here: the join, the top bar, the books and a payout.
  test.setTimeout(150_000);
  const heltz = await schoolId("heltz");
  const base = `/school/${heltz}`;
  const email = freshEmail("existing");
  const learner = await person();
  await learner.goto("/guides");
  await signUp(learner, email);

  // Level 15 needs a pass.
  await say(
    learner,
    "Learner",
    "Opens level 15 before joining: it needs a pass",
  );
  await learner.goto("/model-town-board/play?level=drive-left");
  await expect(
    learner.getByRole("heading", { name: "Level 15 needs a pass" }),
  ).toBeVisible();
  // No pass yet: the top bar carries DriveRush's logo.
  await learner.goto("/learn");
  await expect(topBarBrand(learner)).toHaveAttribute(
    "data-nav-brand",
    "driverush",
  );

  const owner = await as("owner@heltz.test");
  await say(
    owner,
    "Owner",
    "Adds them as a student: an invite, waiting until they pay",
  );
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
  // Join is the school's checkout: they pay Heltz's price, KES 700.
  await say(
    learner,
    "Learner",
    "Taps Join: the school's checkout, KES 700 on Paystack",
  );
  await learner.getByRole("link", { name: "Join" }).click();
  // The invite is the school's own page: its name and one button.
  await expect(
    learner.getByRole("heading", { name: "Join Heltz Driving Academy" }),
  ).toBeVisible();
  await expect(learner.getByText("On your own")).toHaveCount(0);
  await learner.getByRole("button", { name: "Pay KES 700" }).click();
  await payOnPaystack(learner);
  await learner.goto("/account/schools");
  await expect(learner.getByText(/With Heltz Driving Academy/)).toBeVisible();
  // One pass, a school's: the top bar carries the school's logo, going home.
  await say(
    learner,
    "Learner",
    "The top bar now carries Heltz's logo instead of DriveRush's",
  );
  await learner.goto("/learn");
  await expect(topBarBrand(learner)).toHaveAttribute(
    "data-nav-brand",
    "school",
  );
  await expect(
    learner.getByRole("link", { name: "Heltz Driving Academy home" }),
  ).toBeVisible();
  await expect(
    learner
      .getByRole("banner")
      .getByRole("img", { name: "Heltz Driving Academy" }),
  ).toBeVisible();
  await expect(
    learner.getByRole("link", { name: "DriveRush home" }),
  ).toHaveCount(0);
  await learner
    .getByRole("link", { name: "Heltz Driving Academy home" })
    .click();
  await expect(learner).toHaveURL(/\/home$/);
  await learner.goto("/model-town-board/play?level=drive-left");
  await expect(
    learner.getByRole("heading", { name: "Level 15 needs a pass" }),
  ).toHaveCount(0);
  // The board wears the school's cars.
  await say(
    learner,
    "Learner",
    "Now with the school: the board wears Heltz's cars",
  );
  // The board holds their school's livery (`data-school`). Not "Board by
  // Heltz": that line is only there while the board loads, gone before a
  // slowed-down run looks for it. The address never names a school, and
  // asking for another one in it changes nothing: their own school stays.
  const board = learner.locator("[data-board-play]");
  await expect(board).toHaveAttribute("data-school", "heltz");
  await learner.goto("/model-town-board/play?level=drive-left&school=stega");
  await expect(learner).not.toHaveURL(/[?&]school=/);
  await expect(board).toHaveAttribute("data-school", "heltz");
  await learner.goto("/model-town-board/play?level=drive-left&sponsor=stega");
  await expect(learner).not.toHaveURL(/[?&]sponsor=/);
  await expect(board).toHaveAttribute("data-school", "heltz");
  const { data: enrolled } = await db
    .from("school_student_links")
    .select("status")
    .eq("email", email)
    .single();
  expect(enrolled?.status).toBe("active");

  // The owner's statement: 700 paid, DriveRush's 25% (175), Paystack's fee,
  // the rest theirs.
  await say(
    owner,
    "Owner",
    "Reads the statement: KES 700 paid, DriveRush's 25% (KES 175), Paystack's fee, the rest theirs",
  );
  await owner.goto(`${base}/money`);
  // The statement lists each entry (`routes/school/money.tsx`).
  const sale = owner.getByRole("listitem").filter({ hasText: email });
  await expect(sale).toContainText("Learner paid KES 700");
  await expect(sale).toContainText("DriveRush 25% KES 175");
  await expect(sale).toContainText("Paystack fee KES 10.50");
  await expect(sale).toContainText("Yours KES 514.50");

  // DriveRush's books: the sale, and debits equal credits.
  const su = await as("su@driverush.test");
  await say(
    su,
    "DriveRush su",
    "Checks DriveRush's books: the sale is there, debits equal credits",
  );
  await su.goto("/console/finance/journal?kind=sale");
  await expect(
    su
      .getByText(/Platform fee on a Heltz Driving Academy pass, KES 175/)
      .first(),
  ).toBeVisible();
  await su.goto("/console/finance/statements");
  await expect(su.getByText("Debits equal credits")).toBeVisible();

  // Paystack pays out; the hourly check brings it into both books.
  await say(
    su,
    "Time",
    "Paystack pays out; the hourly check brings it into both books",
  );
  await payout();
  // The local stack's own hourly run may hold the school's job: run again
  // until the payout is in.
  await expect(async () => {
    const run = await runPaymentJobs("check");
    expect(run).toMatchObject({ task: "check", started: true, problems: 0 });
    await owner.goto(`${base}/money`);
    // A payout's entry names the bank it reached (Heltz banks with Equity).
    await expect(owner.getByText(/^Paystack paid Equity/).first()).toBeVisible({
      timeout: 3_000,
    });
  }).toPass({ timeout: 60_000 });
  await su.goto("/console/finance/payouts");
  await expect(su.getByText("Matches its sales").first()).toBeVisible();
  await su.goto("/console/finance/statements");
  await expect(su.getByText("Debits equal credits")).toBeVisible();
});

test("someone two schools added says no to one, joins the other, then leaves it", async ({
  as,
  person,
  db,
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

  const learner = await person();
  await learner.goto("/account/schools");
  await signUp(learner, email);
  await learner.goto("/account/schools");
  // Two waiting: neither starts on its own.
  await say(
    learner,
    "Learner",
    "Two schools added them: two invites, neither starts on its own",
  );
  await expect(learner.getByRole("link", { name: "Join" })).toHaveCount(2);
  await learner
    .locator("div", { hasText: /^Heltz Driving Academy/ })
    .getByRole("button", { name: "No thanks" })
    .first()
    .click();
  await expect(learner.getByRole("link", { name: "Join" })).toHaveCount(1);
  // Heltz is never told: to the school the invite is still waiting.
  await say(
    learner,
    "Learner",
    "Says no to Heltz: Heltz is never told, to them it still waits",
  );
  const { data: heltzInvite } = await db
    .from("school_student_links")
    .select("status, user_id")
    .eq("email", email)
    .eq("school_id", await schoolId("heltz"))
    .single();
  expect(heltzInvite).toEqual({ status: "pending", user_id: null });

  await learner.getByRole("link", { name: "Join" }).click();
  await learner
    .getByRole("button", { name: /^Pay KES/ })
    .first()
    .click();
  await payOnPaystack(learner);
  await learner.goto("/account/schools");
  await expect(learner.getByText(/With Top Gear Driving School/)).toBeVisible();

  await learner.getByRole("button", { name: "Leave" }).click();
  await learner
    .getByRole("alertdialog")
    .getByRole("button", { name: "Leave the school" })
    .click();
  await expect(learner.getByText(/With Top Gear Driving School/)).toHaveCount(
    0,
  );
  await expect(
    learner.getByText(/Heltz Driving Academy.*added you/),
  ).toHaveCount(0);
});

test("a learner with their own pass is told of it, pays a school too, and switches", async ({
  as,
  person,
}) => {
  const email = freshEmail("two-passes");
  const learner = await person();
  await learner.goto("/guides");
  await signUp(learner, email);
  await learner.goto("/pass");
  await learner.getByRole("button", { name: "Pay KES 1,200" }).click();
  await payOnPaystack(learner);
  // Their own pass is not a school's: the top bar keeps DriveRush's logo.
  await learner.goto("/learn");
  await expect(topBarBrand(learner)).toHaveAttribute(
    "data-nav-brand",
    "driverush",
  );

  await addStudent(
    await as("owner@heltz.test"),
    `/school/${await schoolId("heltz")}`,
    email,
    "Nairobi CBD",
  );
  await learner.goto("/account/schools");
  await learner.getByRole("link", { name: "Join" }).click();
  await expect(
    learner.getByText(/Your own pass runs to .* days left/),
  ).toBeVisible();
  await learner.getByRole("button", { name: "Pay KES 700" }).click();
  await payOnPaystack(learner);

  // Two passes: the new one is in use; the switcher brings the other back.
  await say(
    learner,
    "Learner",
    "Has two passes: the new one is in use; the switcher brings the other back",
  );
  await learner.goto("/model-town-board/levels");
  await expect(
    learner.getByRole("button", { name: /Playing on: Heltz Driving Academy/ }),
  ).toBeVisible();
  await learner
    .getByRole("button", { name: /Playing on: Heltz Driving Academy/ })
    .click();
  await learner.getByRole("menuitem", { name: /My own progress/ }).click();
  await learner
    .getByRole("alertdialog")
    .getByRole("button", { name: "Switch" })
    .click();
  await expect(
    learner.getByRole("button", { name: /Playing on: My own progress/ }),
  ).toBeVisible({ timeout: 15_000 });

  // Two passes running: the top bar's brand is the pass switcher, showing
  // the pass in use, and it switches too.
  await say(
    learner,
    "Learner",
    "The top bar's logo is now a menu of their two passes; switches back to Heltz there",
  );
  const switcher = learner.getByRole("button", {
    name: "Your pass: My own progress. Choose a pass",
  });
  await expect(switcher).toBeVisible();
  await expect(topBarBrand(learner)).toHaveAttribute(
    "data-nav-brand",
    "switcher",
  );
  await switcher.click();
  const menu = learner.getByRole("menu");
  await expect(
    menu.getByRole("menuitem", { name: /My own progress/ }),
  ).toBeDisabled();
  await menu.getByRole("menuitem", { name: /Heltz Driving Academy/ }).click();
  await learner
    .getByRole("alertdialog")
    .getByRole("button", { name: "Switch" })
    .click();
  await expect(
    learner.getByRole("button", {
      name: "Your pass: Heltz Driving Academy. Choose a pass",
    }),
  ).toBeVisible({ timeout: 15_000 });
});

test("su refunds DriveRush's own pass; a school pass has no refund", async ({
  as,
  person,
}) => {
  const email = freshEmail("own-pass");
  const learner = await person();
  await learner.goto("/guides");
  await signUp(learner, email);
  await learner.goto("/pass");
  await learner.getByRole("button", { name: "Pay KES 1,200" }).click();
  await payOnPaystack(learner);

  const su = await as("su@driverush.test");
  await su.goto(`/console/payments?pq=${encodeURIComponent(email)}`);
  await su.getByRole("link", { name: "Refund" }).click();
  await su.getByRole("dialog").getByRole("button", { name: "Refund" }).click();
  await expect(su.getByText(/Refund asked of Paystack/)).toBeVisible();

  // Paystack's webhook (checked with Paystack) ends the pass and posts it.
  await say(
    su,
    "DriveRush su",
    "Refunds the learner's own pass: it ends, and the books show it",
  );
  await learner.goto("/model-town-board/play?level=drive-left");
  await expect(
    learner.getByRole("heading", { name: "Level 15 needs a pass" }),
  ).toBeVisible();
  await su.goto("/console/finance/journal?kind=refund");
  await expect(su.getByText(/Pass refunded, KES 1200/).first()).toBeVisible();

  // A payment through a school opens the school, never a refund.
  await say(
    su,
    "DriveRush su",
    "A payment through a school has no refund button: it opens the school",
  );
  await su.goto("/console/payments?pq=heltz");
  await expect(
    su.getByRole("link", { name: "Refund", exact: true }),
  ).toHaveCount(0);
});
