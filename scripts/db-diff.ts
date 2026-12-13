/**
 * `npm run db:diff -- <name>`: writes the migration that brings
 * `supabase/migrations` up to `supabase/schemas`, and `npm run db:diff:check`
 * (`--check`, in the pre-push) fails when there is one to write.
 *
 * Since the Supabase CLI 3, `supabase db diff` compares the migrations with
 * the local database and never reads `supabase/schemas`; the declarative
 * diff is `supabase db schema declarative sync`. It also reads the pg_cron
 * jobs and the pgmq queues from the database and writes their removal
 * (`cron.unschedule`, `pgmq.drop_queue`), which on the live project would
 * stop every job and lose every queued email. They are data, made by
 * `private.setup_jobs()` at set-up (scripts/jobs-push.ts) and in the local
 * seed (owner, 2026-11-30), so they are taken out of what is written, and a
 * file left with nothing else is deleted.
 */
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const DIR = "supabase/migrations";

/** Statements about data, never schema: left out of every migration. */
export const DATA_ONLY = [
  /^SET local check_function_bodies = off;$/i,
  /^SELECT cron\.(unschedule|schedule|schedule_in_database)\(/i,
  /^SELECT pgmq\.(create|drop_queue)\(/i,
];

/** A file's SQL without the data statements (and the blank lines they leave). */
export function withoutData(sql: string): { sql: string; schema: string[] } {
  const lines = sql.split("\n");
  const kept = lines.filter(
    (line) => !DATA_ONLY.some((pattern) => pattern.test(line.trim())),
  );
  const schema = kept.map((line) => line.trim()).filter(Boolean);
  const head = lines[0]?.trim() === "SET local check_function_bodies = off;";
  const body = kept
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return {
    sql: `${head ? "SET local check_function_bodies = off;\n\n" : ""}${body}\n`,
    schema,
  };
}

function main() {
  const check = process.argv.includes("--check");
  const name = check
    ? "diff_check"
    : process.argv.slice(2).find((arg) => !arg.startsWith("-"));
  if (!name) {
    console.error("Usage: npm run db:diff -- <name>");
    process.exit(1);
  }

  const before = new Set(readdirSync(DIR));
  const run = spawnSync(
    "npx",
    [
      "supabase",
      "db",
      "schema",
      "declarative",
      "sync",
      "--no-apply",
      "--name",
      name,
    ],
    { encoding: "utf8" },
  );
  const made = readdirSync(DIR)
    .filter((file) => !before.has(file))
    .sort();
  if (run.status !== 0) {
    for (const file of made) rmSync(join(DIR, file));
    console.error(`${run.stdout ?? ""}\n${run.stderr ?? ""}`);
    console.error("supabase db schema declarative sync failed.");
    process.exit(1);
  }

  const changes: { file: string; schema: string[] }[] = [];
  for (const file of made) {
    const path = join(DIR, file);
    const { sql, schema } = withoutData(readFileSync(path, "utf8"));
    if (check || schema.length === 0) rmSync(path);
    else writeFileSync(path, sql);
    if (schema.length > 0) changes.push({ file, schema });
  }

  if (check) {
    if (changes.length === 0) {
      console.log("No schema changes (the jobs and the queues are data).");
      return;
    }
    for (const c of changes) console.error(c.schema.join("\n"));
    console.error(
      "\nThe migrations and supabase/schemas differ: npm run db:diff -- <name>.",
    );
    process.exit(1);
  }
  if (changes.length === 0) {
    console.log("No schema changes: no migration written.");
    return;
  }
  for (const c of changes) console.log(`Wrote ${join(DIR, c.file)}`);
  console.log(
    "Read it, then npm run db:reset, db:gen-types, db:sync and test:db.",
  );
}

if (process.argv[1]?.endsWith("db-diff.ts")) main();
