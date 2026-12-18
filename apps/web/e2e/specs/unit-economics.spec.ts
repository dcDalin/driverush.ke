import { DEMO_PASSWORD, signInWithPassword, signOut } from "../support/flows";
import { expect, say, test } from "../support/teach";

const SHOTS = process.env.E2E_SHOTS;

test("the su reads unit economics and adds a week of ad spend", async ({
  page,
}) => {
  await page.goto("/guides");
  await signInWithPassword(page, "su@driverush.test", DEMO_PASSWORD);
  await say(
    page,
    "DriveRush su",
    "Reads unit economics per kind of customer, then types in a week of ads",
  );
  await page.goto("/console/economics");
  await expect(
    page.getByRole("heading", { name: "Unit economics", level: 1 }),
  ).toBeVisible();
  // Both kinds of customer, each with its own figures and ratios.
  const main = page.getByRole("main");
  await expect(
    main.getByRole("heading", { name: "Learners (direct)" }),
  ).toBeVisible();
  await expect(
    main.getByRole("heading", { name: "Driving schools" }),
  ).toBeVisible();
  await expect(main.getByText("Ratios against the targets")).toBeVisible();
  // The 12-month trends draw (lazy charts).
  await expect(main.locator(".recharts-surface").first()).toBeVisible();
  if (SHOTS)
    await page.screenshot({
      path: `${SHOTS}/overview-${test.info().project.name}.png`,
      fullPage: true,
    });

  // Every figure says what it is and how it was counted.
  await main.getByRole("button", { name: "What LTV means" }).first().click();
  await expect(page.getByText("How we count it")).toBeVisible();
  await page.keyboard.press("Escape");

  // The learners' view: channels, cohorts, personas.
  await page.getByRole("tab", { name: "Learners" }).click();
  await expect(page).toHaveURL(/view=learners/);
  await expect(main.getByRole("heading", { name: "Personas" })).toBeVisible();
  await expect(main.getByRole("heading", { name: "What if" })).toBeVisible();
  if (SHOTS)
    await page.screenshot({ path: `${SHOTS}/learners.png`, fullPage: true });
  await page.getByRole("tab", { name: "Driving schools" }).click();
  await expect(
    main
      .getByRole("table", { name: "Schools by MRR" })
      .or(main.getByText("No school has earned yet.")),
  ).toBeVisible();
  if (SHOTS)
    await page.screenshot({ path: `${SHOTS}/schools.png`, fullPage: true });

  // A week of Meta ads, typed in.
  await page.getByRole("link", { name: "Add spend" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Over").click();
  await page.getByRole("option", { name: "A week" }).click();
  await dialog.getByLabel("Amount (KES)").fill("7000");
  await dialog.getByLabel("Campaign (optional)").fill("e2e-week");
  await dialog.getByRole("button", { name: "Add spend" }).click();
  await expect(dialog).toBeHidden();
  const row = main.getByRole("row", { name: /e2e-week/ });
  await expect(row).toBeVisible();

  // And taken out again.
  await row.getByRole("link", { name: /Remove/ }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Remove it" })
    .click();
  await expect(row).toBeHidden();
  await signOut(page);
});

test("plain staff do not see unit economics", async ({ page }) => {
  await page.goto("/guides");
  await signInWithPassword(page, "admin@driverush.test");
  await page.goto("/console/economics");
  await expect(page.getByText("Su only")).toBeVisible();
  await signOut(page);
});
