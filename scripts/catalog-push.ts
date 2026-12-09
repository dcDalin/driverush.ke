/**
 * Pushes the committed course catalog (supabase/catalog/catalog.json) and
 * the notification kinds (supabase/catalog/notification-kinds.json) to the
 * live project through `public.sync_course_catalog` and
 * `public.sync_notification_kinds` (service role only), then sets up the
 * database jobs (pg_cron: the email kick, the daily notifications, the
 * prune) with the Vault secrets they call the Edge Function with. The
 * Vercel build runs it on every production deploy (scripts/vercel-build.ts,
 * catalog and kinds only); `npm run setup:production` runs it with the
 * jobs. Safe to run twice.
 *
 *   SUPABASE_URL                the project's API URL
 *   SUPABASE_SECRET_KEY         its secret (service role) key
 *   NOTIFICATION_EMAILS_SECRET  the email function's bearer secret (optional:
 *                               without it the jobs are left as they are)
 *   PAYMENT_JOBS_SECRET         the payments function's jobs secret (with it)
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) {
  console.error("Set SUPABASE_URL and SUPABASE_SECRET_KEY.");
  process.exit(1);
}

const catalog = JSON.parse(
  readFileSync(
    join(import.meta.dirname, "..", "supabase/catalog/catalog.json"),
    "utf8",
  ),
) as unknown;

const client = createClient(url, key, { auth: { persistSession: false } });
const { data, error } = await client.rpc("sync_course_catalog", {
  p_catalog: catalog as never,
});
if (error) {
  console.error("Catalog sync failed:", error.message);
  process.exit(1);
}
console.log("Catalog synced:", JSON.stringify(data));

const kinds = JSON.parse(
  readFileSync(
    join(import.meta.dirname, "..", "supabase/catalog/notification-kinds.json"),
    "utf8",
  ),
) as unknown;
const synced = await client.rpc("sync_notification_kinds", {
  p_kinds: kinds as never,
});
if (synced.error) {
  console.error("Notification kinds sync failed:", synced.error.message);
  process.exit(1);
}
console.log("Notification kinds synced:", JSON.stringify(synced.data));

const emailsSecret = process.env.NOTIFICATION_EMAILS_SECRET;
if (!emailsSecret) {
  console.log(
    "No NOTIFICATION_EMAILS_SECRET: the database jobs are left as they are.",
  );
} else {
  const secrets: [string, string][] = [
    ["functions_url", `${url.replace(/\/$/, "")}/functions/v1`],
    ["notification_emails_secret", emailsSecret],
  ];
  const paymentJobsSecret = process.env.PAYMENT_JOBS_SECRET;
  if (paymentJobsSecret)
    secrets.push(["payment_jobs_secret", paymentJobsSecret]);
  for (const [name, value] of secrets) {
    const set = await client.rpc("set_job_secret", {
      p_name: name,
      p_value: value,
    });
    if (set.error) {
      console.error(`Vault secret ${name} failed:`, set.error.message);
      process.exit(1);
    }
  }
  const jobs = await client.rpc("setup_jobs");
  if (jobs.error) {
    console.error("Setting up the jobs failed:", jobs.error.message);
    process.exit(1);
  }
  console.log(
    "Jobs set up: the email kick, daily notifications, the payment jobs, the nightly SQL, the prunes.",
  );
}
