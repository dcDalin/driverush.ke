/**
 * A Playwright context signed in to the dev server, for the scripts that
 * open pages behind the sign-in wall (owner, 2026-12-04: accounts are
 * required): the lesson stills and the lesson scenes' sweep. It signs in
 * through the real sign-in page as one of the local demo accounts
 * (`supabase/seeds/local_demo.sql`, every password `driverush-local-1`):
 * Dan by default, who has his own pass, so no lesson is locked. Another one
 * with `SCENES_AS=<email>`. Local only: the demo accounts exist nowhere
 * else.
 */
import type {
  Browser,
  BrowserContext,
  BrowserContextOptions,
} from "@playwright/test";

/** Every local demo account's password (`seed/src/local.ts`, `DEMO_PASSWORD`). */
const DEMO_PASSWORD = "driverush-local-1";

export const SCENES_AS = process.env.SCENES_AS ?? "dan@learner.test";

export async function signedInContext(
  browser: Browser,
  devUrl: string,
  options: BrowserContextOptions = {},
): Promise<BrowserContext> {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  await page.goto(`${devUrl}/sign-in`, {
    waitUntil: "domcontentloaded",
    timeout: 120_000,
  });
  await page.getByLabel("Email").fill(SCENES_AS);
  await page.getByLabel("Password", { exact: true }).fill(DEMO_PASSWORD);
  await page
    .getByRole("button", { name: /^Sign in$/ })
    .last()
    .click();
  try {
    await page.waitForURL((url) => !url.pathname.startsWith("/sign-in"), {
      timeout: 60_000,
    });
  } catch {
    throw new Error(
      `Could not sign in as ${SCENES_AS} on ${devUrl}: is the local demo seeded (npm run db:reset or db:seed)?`,
    );
  }
  await page.close();
  return context;
}
