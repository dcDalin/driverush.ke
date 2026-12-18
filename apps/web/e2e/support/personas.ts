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
 *   - `runPaymentJobs(task)`: a payment job now, as pg_cron asks the Edge
 *     Function `payments` for it (reconcile, or the daily payouts).
 *   - `payout()`: the fake Paystack pays out what it holds.
 *
 * Everything a test makes is named for the clean-up (`test/support/leftovers.ts`):
 * schools `e2e-…`, accounts `@e2e.test`.
 */
import type {
  Browser,
  BrowserContext,
  BrowserContextOptions,
  Page,
} from "@playwright/test";

import {
  type CheckResult,
  type JobsRequest,
  JobsResult,
  type ReconcileResult,
} from "../../../../supabase/functions/_shared/contracts/payments.ts";
import { FAKE_PAYSTACK_PORT, PERSONAS_ENV } from "./env";
import { signInWithPassword } from "./flows";
import { test as base } from "./teach";

export { serviceDb } from "./db";
import { localStack, serviceDb } from "./db";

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
const FAKE = `http://127.0.0.1:${FAKE_PAYSTACK_PORT}`;

/**
 * Runs a payment job now, as the database's jobs do (pg_cron, then the Edge
 * Function `payments`), so a spec need not wait for the schedule. The
 * secret is the local stack's (supabase/functions/.env); the function asks
 * the one stand-in Paystack (5751).
 */
export function runPaymentJobs(task: "check"): Promise<CheckResult>;
export function runPaymentJobs(task: "reconcile"): Promise<ReconcileResult>;
export async function runPaymentJobs(
  task: JobsRequest["task"],
): Promise<JobsResult> {
  const res = await fetch(`${localStack().url}/functions/v1/payments/jobs`, {
    method: "POST",
    headers: {
      Authorization: "Bearer local-payment-jobs-secret",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ task } satisfies JobsRequest),
  });
  if (!res.ok) throw new Error(`The payments function answered ${res.status}`);
  return JobsResult.parse(await res.json());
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
