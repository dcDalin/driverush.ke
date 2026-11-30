/**
 * Pushes the committed course catalog (supabase/catalog/catalog.json) and
 * the notification kinds (supabase/catalog/notification-kinds.json) to a
 * hosted project through `public.sync_course_catalog` and
 * `public.sync_notification_kinds` (service role only).
 * The deploy workflow runs it after the migrations and before the site
 * (`.github/workflows/deploy.yml`). Safe to run twice.
 *
 *   SUPABASE_URL               the project's API URL
 *   SUPABASE_SERVICE_ROLE_KEY  its secret (service role) key
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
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
