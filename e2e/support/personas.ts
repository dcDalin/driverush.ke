/**
 * What the persona specs share (`e2e/specs/personas/`):
 *
 *   - `person()`: a page in a new browser of its own, for someone not
 *     signed in yet (a learner about to sign up), on the project's device
 *     (a phone in the `phone-personas` project).
 *   - `as(email)`: a page in its own browser, signed in as that person
 *     through the sign-in sheet once per run (the session is kept and
 *     reused), so two people can act side by side in one test: an owner
 *     sends a bank, staff approve it, the owner's page updates.
 *   - `db`: the local stack with the service role, only to look at what a
 *     step did or to move time (a month's end), never to do a person's step.
 *   - `runNightly()`: the nightly job, called the way Vercel Cron calls it.
 *   - `payout()`: the fake Paystack pays out what it holds.
 *
 * Everything a test makes is named for the clean-up (`test/support/leftovers.ts`):
 * schools `e2e-…`, accounts `@e2e.test`.
 */
import { execFileSync } from "node:child_process";

import type {
  Browser,
  BrowserContext,
  BrowserContextOptions,
  Page,
} from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

import type { Database } from "~/database/types";

import { PERSONAS_ENV } from "./env";
import { signInWithPassword } from "./flows";
import { test as base } from "./teach";

let stack: { url: string; serviceKey: string } | null = null;

function localStack() {
  if (stack) return stack;
  const out = execFileSync("npx", ["supabase", "status", "-o", "env"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
  const env = Object.fromEntries(
    out
      .split("\n")
      .map((line) => line.match(/^([A-Z_]+)="?(.*?)"?$/))
      .filter((m): m is RegExpMatchArray => m !== null)
      .map((m) => [m[1], m[2]]),
  );
  stack = { url: env.API_URL!, serviceKey: env.SERVICE_ROLE_KEY! };
  return stack;
}

export function serviceDb() {
  const { url, serviceKey } = localStack();
  return createClient<Database>(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Sessions kept for the run, one per person. */
const sessions = new Map<
  string,
  Awaited<ReturnType<BrowserContext["storageState"]>>
>();

/** The project's device: a phone's screen, touch and browser, or a desktop's. */
type Device = Pick<
  BrowserContextOptions,
  "viewport" | "isMobile" | "hasTouch" | "userAgent" | "deviceScaleFactor"
>;

async function signedInContext(
  browser: Browser,
  baseURL: string,
  email: string,
  device: Device,
) {
  const kept = sessions.get(email);
  const context = await browser.newContext({
    ...device,
    baseURL,
    storageState: kept,
  });
  if (!kept) {
    const page = await context.newPage();
    await page.goto("/guides");
    await signInWithPassword(page, email);
    sessions.set(email, await context.storageState());
    await page.close();
  }
  return context;
}

/** Forgets a person's kept session (after they signed out, say). */
export function forgetSession(email: string) {
  sessions.delete(email);
}

export const PERSONAS_BASE = PERSONAS_ENV.APP_ORIGIN;
const FAKE = PERSONAS_ENV.PAYSTACK_API_BASE;

export async function runNightly() {
  const res = await fetch(`${PERSONAS_BASE}/api/cron/nightly`, {
    headers: { Authorization: `Bearer ${PERSONAS_ENV.CRON_SECRET}` },
  });
  if (!res.ok) throw new Error(`The nightly job answered ${res.status}`);
  return (await res.json()) as Record<string, unknown>;
}

/**
 * Sends the notification emails waiting now, as the database's minute job
 * does (pg_cron, then the Edge Function `notification-emails`), so a spec
 * need not wait for the minute. The secret is the local stack's.
 */
export async function sendQueuedEmails() {
  const res = await fetch(
    `${localStack().url}/functions/v1/notification-emails`,
    {
      method: "POST",
      headers: {
        Authorization: "Bearer local-notification-emails-secret",
        "Content-Type": "application/json",
      },
      body: "{}",
    },
  );
  if (!res.ok) throw new Error(`The email function answered ${res.status}`);
  return (await res.json()) as { claimed: number; sent: number; retry: number };
}

export async function payout() {
  const res = await fetch(`${FAKE}/__test/payout`, { method: "POST" });
  if (!res.ok) throw new Error(`The fake Paystack answered ${res.status}`);
}

/**
 * Whether the persona app was built with theory on (`VITE_THEORY=on`): a dev
 * server reads it from `PERSONAS_ENV`, a CI build has what it was built
 * with. Journeys through lessons skip themselves when it is off.
 */
export async function theoryOn() {
  const res = await fetch(`${PERSONAS_BASE}/theory`, { redirect: "manual" });
  return res.status === 200;
}

/** A school's id by its short name. */
export async function schoolId(slug: string) {
  const { data, error } = await serviceDb()
    .from("schools")
    .select("id")
    .eq("slug", slug)
    .single();
  if (error) throw error;
  return data.id;
}

export const test = base.extend<{
  device: Device;
  person: () => Promise<Page>;
  as: (email: string) => Promise<Page>;
  db: ReturnType<typeof serviceDb>;
}>({
  device: async (
    { viewport, isMobile, hasTouch, userAgent, deviceScaleFactor },
    provide,
  ) => {
    await provide({
      viewport,
      isMobile,
      hasTouch,
      userAgent,
      deviceScaleFactor,
    });
  },
  person: async ({ browser, baseURL, device }, provide) => {
    const opened: BrowserContext[] = [];
    await provide(async () => {
      const context = await browser.newContext({
        ...device,
        baseURL: baseURL ?? PERSONAS_BASE,
      });
      opened.push(context);
      return context.newPage();
    });
    for (const context of opened) await context.close();
  },
  as: async ({ browser, baseURL, device }, provide) => {
    const opened: BrowserContext[] = [];
    await provide(async (email) => {
      const context = await signedInContext(
        browser,
        baseURL ?? PERSONAS_BASE,
        email,
        device,
      );
      opened.push(context);
      return context.newPage();
    });
    for (const context of opened) await context.close();
  },
  // eslint-disable-next-line no-empty-pattern
  db: async ({}, provide) => {
    await provide(serviceDb());
  },
});

export { expect } from "@playwright/test";
