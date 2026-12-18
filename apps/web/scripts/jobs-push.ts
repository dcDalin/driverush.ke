/**
 * Sets up the live project's database jobs (pg_cron: the email kick, the
 * daily notifications, the payment jobs, the nightly SQL, the prunes) with
 * the Vault secrets they call the Edge Functions with. `npm run
 * setup:production` runs it. Safe to run twice. (The course catalog and the
 * notification kinds are migrations: scripts/lib/data-migrations.ts.)
 *
 *   SUPABASE_URL                the project's API URL
 *   SUPABASE_SECRET_KEY         its secret (service role) key
 *   NOTIFICATION_EMAILS_SECRET  the email function's bearer secret
 *   PAYMENT_JOBS_SECRET         the payments function's jobs secret
 */
import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) {
  console.error("Set SUPABASE_URL and SUPABASE_SECRET_KEY.");
  process.exit(1);
}

const emailsSecret = process.env.NOTIFICATION_EMAILS_SECRET;
const paymentJobsSecret = process.env.PAYMENT_JOBS_SECRET;
if (!emailsSecret || !paymentJobsSecret) {
  console.error("Set NOTIFICATION_EMAILS_SECRET and PAYMENT_JOBS_SECRET.");
  process.exit(1);
}

const client = createClient(url, key, { auth: { persistSession: false } });
const secrets: [string, string][] = [
  ["functions_url", `${url.replace(/\/$/, "")}/functions/v1`],
  ["notification_emails_secret", emailsSecret],
  ["payment_jobs_secret", paymentJobsSecret],
];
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
