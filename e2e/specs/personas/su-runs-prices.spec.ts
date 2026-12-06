/**
 * The DriveRush su runs prices (owner, 2026-12-06): the console's Pricing
 * page shows the own passes at their list price; the su schedules an offer
 * (tomorrow, so it never changes what other journeys pay while they run in
 * parallel), sees it scheduled, and stops it; a DriveRush admin who is not
 * the su sees no Pricing page at all.
 */
import { open } from "../../support/flows";
import { expect, test } from "../../support/personas";
import { say } from "../../support/teach";

const kenyaDay = (offsetDays: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Nairobi" }).format(
    new Date(Date.now() + offsetDays * 86_400_000),
  );

test("the su schedules a price offer, then stops it", async ({ as }) => {
  const su = await as("su@driverush.test");
  await say(
    su,
    "DriveRush su",
    "Opens Pricing: the month and the three months at their list prices",
  );
  await open(su, "/console/pricing");
  await expect(su.getByRole("heading", { name: "Pricing" })).toBeVisible();
  await expect(su.getByText("1 month · learner_pass")).toBeVisible();

  const label = `Persona offer ${Date.now().toString(36)}`;
  await say(su, "DriveRush su", "Schedules KES 10 for the month from tomorrow");
  await su.getByRole("link", { name: "New offer" }).click();
  const dialog = su.getByRole("dialog");
  await dialog.getByLabel("Offer price (KES)").fill("10");
  await dialog.getByLabel("Name learners see").fill(label);
  await dialog.getByLabel("From").fill(kenyaDay(1));
  await dialog.getByLabel("Last day").fill(kenyaDay(3));
  await dialog.getByRole("button", { name: "Save the offer" }).click();
  const row = su.getByRole("listitem").filter({ hasText: label });
  await expect(row).toContainText("scheduled");

  await say(su, "DriveRush su", "Stops it before it starts");
  await row.getByRole("link", { name: "Stop" }).click();
  await su
    .getByRole("dialog")
    .getByRole("button", { name: "Stop the offer" })
    .click();
  await expect(row).toContainText("stopped");
  await expect(su.getByText("Offer stopped").first()).toBeVisible();
});

test("a DriveRush admin who is not the su has no Pricing page", async ({
  as,
}) => {
  const admin = await as("admin@driverush.test");
  await open(admin, "/console/pricing");
  await expect(
    admin.getByText("Only a DriveRush su sees and changes prices."),
  ).toBeVisible();
});
