/**
 * `npm run db:backup`: a copy of the live database on this Mac. Supabase's
 * Free plan keeps no backups, and the database holds every account, payment
 * and the books, so take one weekly and before any risky change.
 *
 * Saves three files to `~/Backups/driverush/<when>/` (or `-- --to <folder>`),
 * Supabase's own backup recipe: `roles.sql`, `schema.sql` and `data.sql`
 * (the `public` and `auth` schemas' rows: the app's data and the accounts),
 * plus `backup.json` (sizes and checksums).
 * Restoring them: docs/deploying.md, Backups. The files hold people's
 * personal data: only you can read them, and they never go in the repo (it
 * is public).
 *
 * Asks for the database password (Supabase, Database, Settings; or
 * SUPABASE_DB_PASSWORD in the shell), typed hidden and given to pg_dump in
 * PGPASSWORD, never in an argument. `-- --local` backs up the local stack
 * instead, to try the command or a restore.
 *
 * Needs Docker running (the Supabase CLI runs pg_dump in a container).
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { join, relative, resolve } from "node:path";

import { value } from "./ask";
import { backupDbUrl, backupStamp, PROJECT } from "./project";

/** The repository (a backup never goes inside it: the repo is public). */
const ROOT = resolve(import.meta.dirname, "../../../..");
const CLI = join(ROOT, "node_modules/.bin/supabase");

const args = process.argv.slice(2);
const local = args.includes("--local");
const toAt = args.indexOf("--to");
const takenAt = new Date();
const folder = resolve(
  toAt >= 0 && args[toAt + 1]
    ? args[toAt + 1]!
    : join(
        homedir(),
        "Backups",
        local ? "driverush-local" : "driverush",
        backupStamp(takenAt),
      ),
);

if (!relative(ROOT, folder).startsWith("..")) {
  console.error("Not inside the repo: it is public. Pick a folder outside it.");
  process.exit(1);
}
if (existsSync(folder)) {
  console.error(`${folder} already exists; a backup never overwrites one.`);
  process.exit(1);
}

const url = local
  ? "postgresql://postgres@127.0.0.1:54722/postgres"
  : backupDbUrl();
const password = local
  ? "postgres"
  : await value(
      "SUPABASE_DB_PASSWORD",
      "Supabase, Database, Settings: the database password",
      true,
    );

mkdirSync(folder, { recursive: true, mode: 0o700 });
chmodSync(folder, 0o700);

/** The recipe of Supabase's "Backup and restore using the CLI". */
const DUMPS = [
  { file: "roles.sql", flags: ["--role-only"] },
  { file: "schema.sql", flags: [] },
  // The app's rows and the accounts. Not Storage's: its rows point at
  // files this backup does not hold, and its internal tables are not ours
  // to write (a restore fails on them).
  {
    file: "data.sql",
    flags: ["--data-only", "--use-copy", "--schema", "public,auth"],
  },
] as const;

console.log(
  `Backing up ${local ? "the local stack" : `the live database (${PROJECT.supabaseRef})`} to ${folder}`,
);
for (const { file, flags } of DUMPS) {
  const path = join(folder, file);
  const run = spawnSync(
    CLI,
    ["db", "dump", `--remote=${url}`, ...flags, "-f", path],
    {
      cwd: folder,
      stdio: ["ignore", "inherit", "inherit"],
      env: { ...process.env, PGPASSWORD: password },
    },
  );
  if (run.status !== 0 || !existsSync(path)) {
    console.error(`The ${file} dump failed (above). The folder is incomplete.`);
    process.exit(1);
  }
  chmodSync(path, 0o600);
}

const text = (file: string) => readFileSync(join(folder, file), "utf8");
const problems = [
  !/CREATE TABLE/.test(text("schema.sql")) && "schema.sql has no tables",
  !/COPY "?public"?\."?profiles"?/.test(text("data.sql")) &&
    "data.sql has no profiles",
  !/COPY "?auth"?\."?users"?/.test(text("data.sql")) &&
    "data.sql has no accounts (auth.users)",
].filter(Boolean);
if (problems.length > 0) {
  console.error(`This backup looks wrong: ${problems.join("; ")}.`);
  process.exit(1);
}

const files = DUMPS.map(({ file }) => {
  const bytes = readFileSync(join(folder, file));
  return {
    file,
    bytes: statSync(join(folder, file)).size,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  };
});
writeFileSync(
  join(folder, "backup.json"),
  `${JSON.stringify(
    {
      taken_at: takenAt.toISOString(),
      source: local ? "local" : PROJECT.supabaseRef,
      files,
    },
    null,
    2,
  )}\n`,
  { mode: 0o600 },
);

const kb = (n: number) => `${Math.max(1, Math.round(n / 1024))} KB`;
console.log(
  `Done: ${files.map((f) => `${f.file} ${kb(f.bytes)}`).join(", ")}.\n` +
    `Kept in ${folder} (only you can read it). Not in it: the files in ` +
    `Storage (school logos and liveries); see docs/deploying.md, Backups.`,
);
