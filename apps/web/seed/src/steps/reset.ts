/**
 * Empties the app's tables and auth users (Snaplet `$resetDatabase`), then
 * puts back what every database has: the reference rows, by re-running their
 * migrations (`*_reference_*.sql`, idempotent), so the migration stays their
 * one source; the course catalog and the notification kinds, by re-running
 * theirs in order (`*_catalog.sql`, `*_notification_kinds.sql`, written by
 * `npm run catalog:build` and `npm run notifications:build`; each loads
 * what changed, so all of them in order load the whole), and the stand-in
 * Paystack's banks (as `local_demo.sql` has them), before
 * anything happens that tells someone.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { createSeedClient } from "@snaplet/seed";

import { sql } from "../local";

export async function resetDatabase(root: string) {
  const seed = await createSeedClient();
  await seed.$resetDatabase();

  const migrations = join(root, "../../supabase", "migrations");
  const reference = readdirSync(migrations)
    .filter((file) => /_reference_.*\.sql$/.test(file))
    .sort();
  const data = readdirSync(migrations)
    .filter((file) => /_(catalog|notification_kinds)\.sql$/.test(file))
    .sort();
  for (const file of [...reference, ...data]) {
    await sql.unsafe(readFileSync(join(migrations, file), "utf8"));
  }
  // The stand-in Paystack's banks (e2e/support/fake-paystack.ts, GET /bank).
  await sql`
    insert into public.paystack_banks (code, name)
    values ('68', 'Equity Bank'), ('01', 'KCB Bank')
    on conflict (code) do update set name = excluded.name`;
  return reference;
}
