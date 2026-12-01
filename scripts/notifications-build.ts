/**
 * `npm run notifications:build`: writes the notification kinds from the code
 * (`supabase/functions/_shared/notification-kinds.ts`, which the app re-exports from `app/lib/notifications/kinds.ts`):
 *
 *   supabase/catalog/notification-kinds.json   the kinds (committed)
 *   supabase/seeds/notification_kinds.sql      loads them on `db:reset`
 *
 * Run it after adding or changing a kind, and commit both. `kinds.test.ts`
 * fails until you do. Hosted projects get them from the deploy workflow
 * (`scripts/catalog-push.ts`).
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";

import { format } from "prettier";

import { kindsCatalog } from "../app/lib/notifications/kinds";

const root = join(import.meta.dirname, "..");
const kinds = kindsCatalog();
// In the house style, so `npm run format:check` passes as written.
writeFileSync(
  join(root, "supabase/catalog/notification-kinds.json"),
  await format(JSON.stringify(kinds), { parser: "json" }),
);
const quote = "$kinds$";
writeFileSync(
  join(root, "supabase/seeds/notification_kinds.sql"),
  [
    "-- The notification kinds (supabase/catalog/notification-kinds.json),",
    "-- loaded on every `db:reset`. Written by `npm run notifications:build`;",
    "-- never edit by hand. Hosted projects get them from the deploy workflow.",
    `select private.notification_kinds_sync(${quote}${JSON.stringify(kinds)}${quote}::jsonb);`,
    "",
  ].join("\n"),
);
console.log(`Wrote ${kinds.length} notification kinds.`);
