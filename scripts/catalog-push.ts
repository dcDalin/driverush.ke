/**
 * Pushes the committed course catalog (supabase/catalog/catalog.json) to a
 * hosted project through `public.sync_course_catalog` (service role only).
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
