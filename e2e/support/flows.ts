/**
 * Steps the specs share, done the way a person does them: through the
 * sign-in sheet and the pages, never by calling the API behind them.
 *
 * Buttons are looked up where they live: the account button in the top bar
 * (`banner`), the sheet's submit inside the sheet (`dialog`). Pages such as
 * `/school` show their own "Sign in" button to a signed-out visitor, so an
 * unscoped lookup would find two.
 */
import { expect, type Page } from "@playwright/test";

import { latestCode, mailIds } from "./mail";

export const DEMO_PASSWORD = "driverush-local-1";

/**
 * Opens a page as `page.goto` does. The app reloads itself now and then
 * (the progress sync bringing an account's progress down, a new build):
 * a navigation that lands on such a reload is aborted, so it is tried once
 * more.
 */
export async function open(page: Page, path: string) {
  try {
    await page.goto(path);
  } catch (error) {
    if (!/ERR_ABORTED|interrupted by another navigation/.test(String(error)))
      throw error;
    await page.goto(path);
  }
}

export function freshEmail(label: string) {
  return `e2e-${label}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}@e2e.test`;
}

/** The top bar's account button: "Sign in" for a guest, "Your account" once signed in. */
export function accountButton(page: Page, name: "Sign in" | "Your account") {
  return page.getByRole("banner").getByRole("button", { name, exact: true });
}

function sheetSubmit(page: Page) {
  return page
    .getByRole("dialog")
    .getByRole("button", { name: "Sign in", exact: true });
}

async function openSheet(page: Page) {
  await accountButton(page, "Sign in").click();
  await expect(
    page.getByRole("heading", { name: /Sign in|Save your progress/ }),
  ).toBeVisible();
}

function sheetButton(page: Page, name: string) {
  return page.getByRole("dialog").getByRole("button", { name, exact: true });
}

/** A new account: email and password, then the code emailed to confirm it. */
export async function signUp(
  page: Page,
  email: string,
  password = DEMO_PASSWORD,
) {
  await openSheet(page);
  await sheetButton(page, "Create an account").click();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  const before = await mailIds(email);
  await sheetButton(page, "Create account").click();
  const code = await latestCode(email, before);
  await page.getByLabel("Code").fill(code);
  await sheetButton(page, "Confirm and sign in").click();
  await expect(accountButton(page, "Your account")).toBeVisible();
}

export async function signInWithPassword(
  page: Page,
  email: string,
  password = DEMO_PASSWORD,
) {
  await openSheet(page);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await sheetSubmit(page).click();
  await expect(accountButton(page, "Your account")).toBeVisible();
}

/**
 * Sets a password with an emailed code, which also signs in (on a code
 * session, not a password one). The same password again is accepted.
 */
export async function resetPassword(
  page: Page,
  email: string,
  password = DEMO_PASSWORD,
) {
  await openSheet(page);
  await sheetButton(page, "Forgot your password?").click();
  await page.getByLabel("Email").fill(email);
  const before = await mailIds(email);
  await sheetButton(page, "Email me a code").click();
  const code = await latestCode(email, before);
  await page.getByLabel("Code").fill(code);
  await page.getByRole("textbox", { name: "New password" }).fill(password);
  await sheetButton(page, "Set password and sign in").click();
  await expect(accountButton(page, "Your account")).toBeVisible();
}

/**
 * Signs out, then waits for the reload that follows: the app clears the
 * phone's progress and reloads once signed out (`progress-sync.tsx`), so the
 * next step must not start before that page has loaded.
 */
export async function signOut(page: Page) {
  // A dashboard (school, console) has its own frame, with sign-out in the
  // menu's foot and no account button: sign out from a page of the site.
  if (/\/(school|console)(\/|$)/.test(new URL(page.url()).pathname)) {
    await page.goto("/guides");
  }
  await accountButton(page, "Your account").click();
  const reloaded = page.waitForEvent("load");
  await page.getByRole("button", { name: "Sign out" }).click();
  await reloaded;
  await expect(accountButton(page, "Sign in")).toBeVisible();
}
