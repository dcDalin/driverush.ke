/**
 * Accounts (owner, 2026-12-04: nobody practises signed out). A new learner
 * goes from a product page to sign up, confirms the email with a code,
 * answers /welcome (name, username, public), and lands on the page they
 * wanted; signs out; signs back in with the password; forgets it and sets a
 * new one with a code. Google's button sends the browser straight to Google
 * with our own callback (the real round trip needs a person).
 */
import {
  accountButton,
  freshEmail,
  onboard,
  ready,
  resetPassword,
  signInWithPassword,
  signOut,
} from "../support/flows";
import { latestCode, mailIds } from "../support/mail";
import { expect, say, test } from "../support/teach";

test(
  "a new learner signs up from a product page and lands back on it",
  { tag: "@smoke" },
  async ({ page }) => {
    const email = freshEmail("signup");
    await page.goto("/model-town-board/levels");
    await say(
      page,
      "Visitor",
      "Opens the levels: the app asks them to sign in",
    );
    await expect(page).toHaveURL(
      /\/sign-in\?next=%2Fmodel-town-board%2Flevels/,
    );

    await page.getByRole("link", { name: "Create an account" }).click();
    await expect(page).toHaveURL(/\/sign-up\?next=/);
    await ready(page);
    // The address changes before the sign-up page is drawn (its code may
    // still be loading), and the sign-in page has an Email and a Password
    // too: wait for sign-up's own button, or the typing goes into the page
    // that is leaving and sign-up is sent empty.
    await expect(
      page.getByRole("button", { name: "Create account", exact: true }),
    ).toBeVisible();
    await say(page, "Visitor", "Makes an account with an email and a password");
    await page.getByLabel("Email").fill(email);
    await page
      .getByLabel("Password", { exact: true })
      .fill("driverush-local-1");
    const before = await mailIds(email);
    await page
      .getByRole("button", { name: "Create account", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: /Confirm your/ }),
    ).toBeVisible();
    await ready(page);
    // The address it waits on is never in the URL.
    expect(page.url()).not.toContain(encodeURIComponent(email));
    await page.getByLabel("Code").fill(await latestCode(email, before));
    await page.getByRole("button", { name: "Confirm and continue" }).click();

    await say(page, "Learner", "Picks a name, a username and stays public");
    await expect(page).toHaveURL(/\/welcome\?next=/);
    const username = `e2e_${Date.now().toString(36)}`;
    await onboard(page, { name: "Wanjiru Kamau", username });
    await expect(page).toHaveURL(/\/model-town-board\/levels$/);
    await expect(accountButton(page, "Your account")).toBeVisible();

    await say(page, "Learner", "Signs out, then back in with the password");
    await signOut(page);
    await page.goto("/leaderboard");
    await expect(page).toHaveURL(/\/sign-in/);
    await signInWithPassword(page, email);
    await expect(page).toHaveURL(/\/leaderboard$/);

    await say(
      page,
      "Learner",
      "Forgets the password and sets a new one with a code",
    );
    await signOut(page);
    await page.goto("/account/settings");
    await resetPassword(page, email, "newpassword-2026");
    await expect(page).toHaveURL(/\/account\/settings$/);
    await expect(page.getByText(`@${username}`).first()).toBeVisible();
  },
);

test("a wrong email is explained in the field", async ({ page }) => {
  await page.goto("/sign-in");
  await ready(page);
  await say(
    page,
    "Visitor",
    "Mistypes their email: the field says what is wrong",
  );
  await page.getByLabel("Email").fill("wanjiru");
  await page.getByLabel("Password", { exact: true }).fill("x");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByText("Type a full email address, like name@gmail.com."),
  ).toBeVisible();
});

test("an email that already has an account is told so", async ({ page }) => {
  await page.goto("/sign-up");
  await ready(page);
  await page.getByLabel("Email").fill("amina@learner.test");
  await page.getByLabel("Password", { exact: true }).fill("driverush-local-1");
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await expect(page.getByText(/already has an account/)).toBeVisible();
});

test("Google's button sends the browser to Google with our callback", async ({
  page,
  baseURL,
}) => {
  await page.goto("/sign-in?next=%2Flearn");
  await ready(page);
  const leaving = page.waitForRequest((r) =>
    r.url().startsWith("https://accounts.google.com/o/oauth2/v2/auth"),
  );
  await page.getByRole("button", { name: "Continue with Google" }).click();
  const url = new URL((await leaving).url());
  // Google names the callback's site on its page: ours, never Supabase's.
  expect(url.searchParams.get("redirect_uri")).toBe(
    `${new URL(baseURL!).origin}/auth/callback`,
  );
  expect(url.searchParams.get("code_challenge_method")).toBe("S256");
});
