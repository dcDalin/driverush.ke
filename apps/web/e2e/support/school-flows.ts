/**
 * Steps of the school journeys, done through the console's and the
 * dashboard's own pages and modals, as staff and owners do them.
 */
import { expect, type Page } from "@playwright/test";

export const slugFor = (label: string) =>
  `e2e-${label}${Date.now().toString(36)}`.toLowerCase();

/** A small real PNG (a red square), for logo uploads. */
export async function logoPng() {
  const { default: sharp } = await import("sharp");
  return sharp({
    create: { width: 64, height: 64, channels: 4, background: "#e5243b" },
  })
    .png()
    .toBuffer();
}

/** Staff: "New school" in the console; lands on its page. */
export async function createSchool(
  page: Page,
  {
    name,
    slug,
    ownerEmail = "",
  }: { name: string; slug: string; ownerEmail?: string },
) {
  await page.goto("/console/schools/new");
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("School name").fill(name);
  await dialog.getByLabel("Short name (for links)").fill(slug);
  if (ownerEmail)
    await dialog.getByLabel("Owner's email (optional)").fill(ownerEmail);
  await dialog.getByRole("button", { name: "Create school" }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
  const id = page.url().match(/schools\/([0-9a-f-]{36})/)?.[1];
  if (!id) throw new Error("No school id in the address");
  return id;
}

/** Owner or staff: "Add branch" on a school's Branches page. */
export async function addBranch(
  page: Page,
  base: string,
  name: string,
  town = "Nairobi",
) {
  await page.goto(`${base}/branches/add`);
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Branch name").fill(name);
  await dialog.getByLabel("Town").fill(town);
  await dialog.getByRole("button", { name: "Add branch" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText(name).first()).toBeVisible();
}

/** Owner or staff: "Add admin" for some branches. */
export async function addAdmin(
  page: Page,
  base: string,
  email: string,
  branches: string[],
) {
  await page.goto(`${base}/team/add`);
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Admin's email").fill(email);
  for (const branch of branches) await dialog.getByLabel(branch).check();
  await dialog.getByRole("button", { name: "Add admin" }).click();
  await expect(dialog).toHaveCount(0);
}

/** Owner or branch admin: "Add student" over the students' invites list. */
export async function addStudent(
  page: Page,
  base: string,
  email: string,
  branch?: string,
) {
  await page.goto(`${base}/students/add?tab=manage`);
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Student's email").fill(email);
  if (branch) {
    await dialog.getByLabel("Branch").click();
    await page.getByRole("option", { name: branch }).click();
  }
  await dialog.getByRole("button", { name: "Add student" }).click();
  await expect(page.getByText(/Invite sent/)).toBeVisible();
}

/**
 * Owner: the bank, sent for DriveRush's check: searched in Paystack's list,
 * the number pasted with spaces, then checked on the summary before it goes.
 */
export async function sendBank(page: Page, base: string, accountName: string) {
  await page.goto(`${base}/passes/bank`);
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("combobox", { name: "Bank" }).click();
  await page.getByPlaceholder("Search banks").fill("Equ");
  await page.getByRole("option", { name: "Equity Bank" }).click();
  await dialog.getByLabel("Account number").fill("0123 4543 21");
  await dialog.getByLabel("Account name").fill(accountName);
  await dialog.getByRole("button", { name: "Continue" }).click();
  await expect(dialog.getByText("0123 4543 21")).toBeVisible();
  await expect(
    dialog.getByText("Check it against your bank letter", { exact: true }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: /^Send/ }).click();
  await expect(page.getByText(/Bank sent to DriveRush/)).toBeVisible();
}

/** On Paystack's (fake) page, pay; back on /pass/done. */
export async function payOnPaystack(page: Page) {
  await expect(
    page.getByRole("heading", { name: "Fake Paystack" }),
  ).toBeVisible();
  await page.getByRole("button", { name: /^Pay KES/ }).click();
  await expect(
    page.getByRole("heading", { name: "You have the full course" }),
  ).toBeVisible();
}

/**
 * The person says yes to a school's invitation on /school (owner,
 * 2026-11-30: nobody joins a school without accepting), and lands on its
 * dashboard.
 */
export async function acceptMemberInvite(page: Page, schoolName: string) {
  await page.goto("/school");
  const card = page
    .getByText(schoolName, { exact: true })
    .locator("xpath=ancestor::*[.//button[normalize-space()='Accept']][1]");
  await card.getByRole("button", { name: "Accept" }).click();
  await expect(page).toHaveURL(/\/school\/[0-9a-f-]{36}/);
}

/** The bell's unread count, from its accessible name. */
export function notificationBell(page: Page) {
  return page.getByRole("button", { name: /^Notifications, / });
}
