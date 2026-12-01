/**
 * `npm run db:diff:check`: the migrations build exactly the database the
 * schema files describe (`supabase db diff` finds nothing to add).
 *
 * Two kinds of statement are data, not schema, and are left out on purpose
 * (owner, 2026-11-30): the pg_cron jobs and the pgmq queue, which
 * `private.setup_jobs()` makes at deploy (scripts/catalog-push.ts) and in
 * the local seed. The diff engine reads them from the database, so they
 * would otherwise show up here. Anything else fails the check.
 */
import { spawnSync } from "node:child_process";

const DATA_ONLY = [
  /^SET local check_function_bodies = off;$/,
  /^SELECT cron\.schedule_in_database\(/,
  /^SELECT pgmq\.create\(/,
];

const run = spawnSync("npx", ["supabase", "db", "diff"], {
  encoding: "utf8",
});
const out = `${run.stdout ?? ""}\n${run.stderr ?? ""}`;
if (run.status !== 0) {
  console.error(out);
  console.error("supabase db diff failed.");
  process.exit(1);
}
if (out.includes("No schema changes found")) {
  console.log("No schema changes.");
  process.exit(0);
}

const json = out
  .split("\n")
  .reverse()
  .find((line) => line.trim().startsWith("{"));
let diff = "";
try {
  diff = (JSON.parse(json ?? "{}") as { diff?: string }).diff ?? "";
} catch {
  console.error(out);
  console.error("Could not read the diff.");
  process.exit(1);
}

const left = diff
  .split("\n")
  .map((line) => line.trim())
  .filter((line) => line && !DATA_ONLY.some((pattern) => pattern.test(line)));
if (left.length > 0) {
  console.error(left.join("\n"));
  console.error(
    "\nThe migrations and supabase/schemas differ: run npm run db:baseline (no hosted database yet) or npm run db:diff <name>.",
  );
  process.exit(1);
}
console.log("No schema changes (the jobs and the queue are data).");
