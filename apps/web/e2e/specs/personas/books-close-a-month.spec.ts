/**
 * The books' month end, as DriveRush su: revenue is earned over the days of
 * a pass; last month is closed, and nothing can then be dated inside it; an
 * adjusting entry must use two accounts; the journal downloads as CSV.
 */
import { monthRange, previousMonth, today } from "~/lib/ledger/dates";

import { expect, test } from "../../support/personas";
import { say } from "../../support/teach";

test("su closes last month; the books hold", async ({ as }) => {
  const su = await as("su@driverush.test");
  await say(
    su,
    "DriveRush su",
    "Closes last month in the books, so nothing more is posted to it",
  );
  const last = previousMonth(today().slice(0, 7));

  await su.goto("/console/finance/periods");
  const row = su
    .getByRole("listitem")
    .filter({ hasText: new RegExp(lastLabel(last)) });
  if (await row.getByRole("link", { name: "Reopen" }).count()) {
    await row.getByRole("link", { name: "Reopen" }).click();
    await su
      .getByRole("dialog")
      .getByLabel("Why")
      .fill("Reopened by the e2e run");
    await su
      .getByRole("dialog")
      .getByRole("button", { name: "Reopen the month" })
      .click();
    await expect(su.getByText("Month reopened.")).toBeVisible();
  }
  await row.getByRole("link", { name: "Close" }).click();
  await su
    .getByRole("dialog")
    .getByRole("button", { name: "Close the month" })
    .click();
  await expect(su.getByText("Month closed.")).toBeVisible();

  // An adjusting entry dated in the closed month is refused.
  await say(
    su,
    "DriveRush su",
    "Tries an adjusting entry dated in the closed month: refused",
  );
  await su.goto("/console/finance/journal/adjust");
  const adjust = su.getByRole("dialog");
  await adjust.getByLabel("Date").fill(monthRange(last).first);
  await adjust.getByLabel("Debit").click();
  await su.getByRole("option", { name: "1010 Bank" }).click();
  await adjust.getByLabel("Credit").click();
  await su.getByRole("option", { name: "1010 Bank" }).click();
  await adjust.getByLabel("Amount (KES)").fill("10");
  await adjust.getByLabel("Why").fill("Testing a closed month");
  await adjust.getByRole("button", { name: "Post the entry" }).click();
  // Same account twice is refused before it is sent.
  await say(
    su,
    "DriveRush su",
    "Puts the same account on both sides: refused before it is sent",
  );
  await expect(
    adjust.getByText("Debit and credit go to two different accounts."),
  ).toBeVisible();
  await adjust.getByLabel("Credit").click();
  await su.getByRole("option", { name: "1020 Paystack balance" }).click();
  await adjust.getByRole("button", { name: "Post the entry" }).click();
  await expect(su.getByText(/That month is closed/)).toBeVisible();

  // Reopen it again for the next run, with the reason kept.
  await say(su, "DriveRush su", "Reopens the month, with the reason kept");
  await su.goto("/console/finance/periods");
  await row.getByRole("link", { name: "Reopen" }).click();
  await su
    .getByRole("dialog")
    .getByLabel("Why")
    .fill("Reopened after the e2e run");
  await su
    .getByRole("dialog")
    .getByRole("button", { name: "Reopen the month" })
    .click();
  await expect(su.getByText("Month reopened.")).toBeVisible();

  // The journal as a CSV.
  await say(su, "DriveRush su", "Downloads the journal as a CSV");
  await su.goto("/console/finance/journal");
  const download = su.waitForEvent("download");
  await su.getByRole("button", { name: "CSV" }).click();
  expect((await download).suggestedFilename()).toBe("driverush-journal.csv");
});

function lastLabel(month: string) {
  return new Intl.DateTimeFormat("en-KE", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  }).format(new Date(`${month}-01T00:00:00Z`));
}
