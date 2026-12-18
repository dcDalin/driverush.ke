/**
 * `npm run notifications:build`: writes the notification kinds from the code
 * (`supabase/functions/_shared/notification-kinds.ts`, which the app re-exports from `app/lib/notifications/kinds.ts`):
 *
 *   supabase/catalog/notification-kinds.json   the kinds (committed)
 *   supabase/migrations/<version>_notification_kinds.sql
 *                                              when they changed
 *
 * Run it after adding or changing a kind, and commit both. `kinds.test.ts`
 * fails until you do. Supabase's GitHub integration applies the migration on
 * the push to `main` (scripts/lib/data-migrations.ts).
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";

import { format } from "prettier";

import { kindsCatalog } from "../app/lib/notifications/kinds";
import {
  jsonHash,
  kindsStatement,
  latestDataHash,
  writeDataMigration,
} from "./lib/data-migrations";

const root = join(import.meta.dirname, "..");
const kinds = kindsCatalog();
// In the house style, so `npm run format:check` passes as written.
writeFileSync(
  join(root, "../../supabase/catalog/notification-kinds.json"),
  await format(JSON.stringify(kinds), { parser: "json" }),
);
const hash = jsonHash(kinds);
if (latestDataHash("notification_kinds") !== hash) {
  // Always the whole list: the sync retires every kind not in it.
  const path = writeDataMigration(
    "notification_kinds",
    hash,
    [
      "The notification kinds, whole.",
      "Written by `npm run notifications:build`; never edit by hand.",
    ],
    kindsStatement(kinds),
  );
  console.log(`Wrote ${path.slice(root.length + 1)}.`);
}
console.log(`Wrote ${kinds.length} notification kinds.`);
