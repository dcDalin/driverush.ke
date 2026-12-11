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

import { LOCAL_STAFF_TOTP_SECRET, totpCode } from "../../test/support/totp";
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

/**
 * The account page the address names, once React owns its fields
 * (`data-live`, `AuthFrame`). Checked in the page, as one test: the address
 * changes before the next page is drawn, and the page that is leaving is
 * live too (sign in has an Email and a Password, as sign up does).
 */
export async function ready(page: Page) {
  await page.waitForFunction(
    () =>
      document.querySelector<HTMLElement>("main[data-live]")?.dataset.live ===
      window.location.pathname,
  );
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
  await passTwoStep(page, email);
  await landed(page);
}

/**
 * Staff's authenticator secrets set up in this run, by email: the demo
 * staff have the seed's (LOCAL_STAFF_TOTP_SECRET).
 */
const twoStepSecrets = new Map<string, string>();

/**
 * Staff's second step (owner, 2026-12-06), when the page after the password
 * is `/sign-in/two-step`: the code from their authenticator, set up first
 * when they have none (the secret the page shows, as typed into an app).
 * Anyone else is never asked, and this does nothing.
 */
export async function passTwoStep(page: Page, email: string) {
  await page.waitForURL(
    (url) =>
      !["/sign-in", "/forgot-password", "/reset-password"].includes(
        url.pathname,
      ),
    { waitUntil: "domcontentloaded" },
  );
  if (new URL(page.url()).pathname !== "/sign-in/two-step") return;
  await ready(page);
  const setUp = page.getByRole("button", { name: "Set up", exact: true });
  const code = page.getByLabel("Code");
  await expect(setUp.or(code)).toBeVisible();
  if (await setUp.isVisible()) {
    await setUp.click();
    const secret = page.locator("[data-two-step-secret]");
    await expect(secret).toBeVisible();
    twoStepSecrets.set(email, ((await secret.textContent()) ?? "").trim());
  }
  await code.fill(
    totpCode(twoStepSecrets.get(email) ?? LOCAL_STAFF_TOTP_SECRET),
  );
  await page.getByRole("button", { name: "Continue", exact: true }).click();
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
  // Staff with an authenticator are asked its code before the password is
  // set (owner, 2026-12-06), on the same page.
  const authCode = page.getByLabel("Code from your authenticator app");
  await expect(async () => {
    const asked = await authCode.isVisible();
    const moved = new URL(page.url()).pathname !== "/reset-password";
    expect(asked || moved).toBe(true);
  }).toPass();
  if (await authCode.isVisible()) {
    await authCode.fill(
      totpCode(twoStepSecrets.get(email) ?? LOCAL_STAFF_TOTP_SECRET),
    );
    await page
      .getByRole("button", { name: "Set password and sign in" })
      .click();
  }
  await passTwoStep(page, email);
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
