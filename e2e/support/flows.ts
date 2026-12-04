/**
 * Steps the specs share, done the way a person does them: through the
 * account pages (owner, 2026-12-04: `/sign-in`, `/sign-up`, the code page,
 * `/welcome`, `/forgot-password`), never by calling the API behind them.
 * Each comes back to the page the spec was on (`next`), as a person sent to
 * sign in does.
 *
 * Buttons are looked up where they live: the account button in the top bar
 * (`banner`).
 */
import { expect, type Page } from "@playwright/test";

import { serviceDb } from "./db";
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

/** The top bar's account entry: a "Sign in" link for a guest, "Your account" once signed in. */
export function accountButton(page: Page, name: "Sign in" | "Your account") {
  const bar = page.getByRole("banner");
  return name === "Sign in"
    ? bar.getByRole("link", { name, exact: true })
    : bar.getByRole("button", { name, exact: true });
}

/**
 * Where the spec is now, as the account pages' `next` (none on a blank
 * page). On an account page already (the wall sent them), its own `next`.
 */
function here(page: Page) {
  const url = page.url();
  if (!url.startsWith("http")) return "";
  const { pathname, search, searchParams } = new URL(url);
  if (
    /^\/(sign-in|sign-up|welcome|forgot-password|reset-password)/.test(pathname)
  ) {
    const next = searchParams.get("next");
    return next ? `?next=${encodeURIComponent(next)}` : "";
  }
  return pathname === "/"
    ? ""
    : `?next=${encodeURIComponent(pathname + search)}`;
}

/** An account page, once React owns its fields (`data-live`, `AuthFrame`). */
export async function ready(page: Page) {
  await page.locator("main[data-live]").waitFor();
}

/**
 * Waits for the page after an account page: the app, signed in, and the
 * phone's progress compared with the account's (the first sync may reload
 * the page once; `data-synced` is set when no reload follows).
 */
async function landed(page: Page) {
  // The page's own `load` can wait on a slow third party (analytics); the
  // first sync below is what says the app is ready.
  await page.waitForURL(
    (url) =>
      !/^\/(sign-in|sign-up|welcome|forgot-password|reset-password)/.test(
        url.pathname,
      ),
    { waitUntil: "domcontentloaded" },
  );
  await page.locator("html[data-synced]").waitFor({
    state: "attached",
    timeout: 30_000,
  });
}

/**
 * The profile's first questions (`/welcome`), as a new account answers
 * them: a name, a username (the one suggested, or `username`) and public.
 */
export async function onboard(
  page: Page,
  { name = "E2E Learner", username }: { name?: string; username?: string } = {},
) {
  await expect(page.getByRole("heading", { name: /Welcome to/ })).toBeVisible();
  await ready(page);
  await page.getByLabel("Your name").fill(name);
  const box = page.getByLabel("Username");
  await box.fill(
    username ??
      `e2e_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
  );
  await page.getByRole("button", { name: "Let's go" }).click();
  await landed(page);
}

/**
 * A new account: email and password, the code emailed to confirm it, then
 * /welcome. Back on the page it started from.
 */
export async function signUp(
  page: Page,
  email: string,
  password = DEMO_PASSWORD,
  profile: { name?: string; username?: string } = {},
) {
  await page.goto(`/sign-up${here(page)}`);
  await ready(page);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  const before = await mailIds(email);
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  const code = await latestCode(email, before);
  await ready(page);
  await page.getByLabel("Code").fill(code);
  await page.getByRole("button", { name: "Confirm and continue" }).click();
  await page.waitForURL(/\/welcome/);
  await onboard(page, profile);
}

export async function signInWithPassword(
  page: Page,
  email: string,
  password = DEMO_PASSWORD,
) {
  await page.goto(`/sign-in${here(page)}`);
  await ready(page);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await landed(page);
}

/**
 * Sets a password with an emailed code, which signs in with it too (a
 * password session). The same password again is accepted.
 */
export async function resetPassword(
  page: Page,
  email: string,
  password = DEMO_PASSWORD,
) {
  await page.goto(`/forgot-password${here(page)}`);
  await ready(page);
  await page.getByLabel("Email").fill(email);
  const before = await mailIds(email);
  await page.getByRole("button", { name: "Email me a code" }).click();
  const code = await latestCode(email, before);
  await ready(page);
  await page.getByLabel("Code").fill(code);
  await page.getByRole("textbox", { name: "New password" }).fill(password);
  await page.getByRole("button", { name: "Set password and sign in" }).click();
  await landed(page);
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
  // On a public page the top bar says "Sign in"; on a page behind the wall
  // the reload lands on the sign-in page itself.
  await expect(
    accountButton(page, "Sign in").or(
      page.getByRole("heading", { name: /Welcome back/ }),
    ),
  ).toBeVisible();
}

/**
 * A learner of the spec's own, for a journey that is not about signing up
 * (owner, 2026-12-04: nobody practises signed out): a confirmed, onboarded
 * account made with the service role (no email, so the local stack's email
 * limit is left to the sign-up journeys), then signed in on the page the way
 * a person does, back on the page the spec was on. Returns its email.
 */
export async function newLearner(page: Page, label = "learner") {
  const email = freshEmail(label);
  const db = serviceDb();
  const { data, error } = await db.auth.admin.createUser({
    email,
    password: DEMO_PASSWORD,
    email_confirm: true,
    user_metadata: { full_name: "E2E Learner" },
  });
  if (error) throw error;
  const username = `e2e_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  const onboarded = await db
    .from("profiles")
    .update({ username, onboarded_at: new Date().toISOString() })
    .eq("id", data.user.id);
  if (onboarded.error) throw onboarded.error;
  await signInWithPassword(page, email);
  return email;
}

/**
 * The board's game page has loaded: its "Loading the board" screens (the
 * game's code, then the 3D table with its cars, paint and physics) are
 * gone. CI draws WebGL without a GPU, where that can take most of a minute
 * (a phone's GPU does it in a few seconds), so a check of a level's words
 * waits for this first.
 */
export async function boardLoaded(page: Page, timeout = 90_000) {
  // Visible ones only: the game keeps a loader in the page, hidden, once
  // the table is up.
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Loading the board", visible: true }),
  ).toHaveCount(0, { timeout });
}
