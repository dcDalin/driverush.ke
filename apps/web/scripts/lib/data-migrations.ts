/**
 * Data the code owns (the course catalog, the notification kinds) reaches
 * every database as a migration (owner, 2026-12-09): Supabase's GitHub
 * integration applies it in order with the schema it needs, and no build
 * writes to the database. `npm run catalog:build` and
 * `npm run notifications:build` call `writeDataMigration` when what they
 * built changed; `data-migrations.test.ts` fails when a committed file is
 * ahead of its latest migration.
 *
 * Each migration names the hash it brings the database to on a line of its
 * own (`-- catalog-hash: <hash>`), so the newest one says what a database
 * that ran them all holds.
 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export type DataKind = "catalog" | "notification_kinds";

const ROOT = join(import.meta.dirname, "..", "..");
export const MIGRATIONS = join(ROOT, "../../supabase/migrations");

const MARK: Record<DataKind, string> = {
  catalog: "catalog-hash",
  notification_kinds: "kinds-hash",
};

/** A short, stable hash of a JSON value (the kinds have none of their own). */
export function jsonHash(value: unknown) {
  return createHash("sha256")
    .update(JSON.stringify(value))
    .digest("hex")
    .slice(0, 16);
}

/** The hash the newest migration of a kind brings a database to, or null. */
export function latestDataHash(
  kind: DataKind,
  dir = MIGRATIONS,
): string | null {
  const files = readdirSync(dir)
    .filter((f) => f.endsWith(`_${kind}.sql`))
    .sort();
  const last = files.at(-1);
  if (!last) return null;
  const line = readFileSync(join(dir, last), "utf8").match(
    new RegExp(`^-- ${MARK[kind]}: (\\S+)$`, "m"),
  );
  return line?.[1] ?? null;
}

/** A migration version after every one there (UTC, to the second). */
function nextVersion(dir: string) {
  const now = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);
  const last = readdirSync(dir)
    .map((f) => f.slice(0, 14))
    .filter((v) => /^\d{14}$/.test(v))
    .sort()
    .at(-1);
  return last && last >= now ? String(BigInt(last) + 1n) : now;
}

/**
 * Writes the next migration of a kind: `comment` lines, the hash line and
 * one statement. Returns its path.
 */
export function writeDataMigration(
  kind: DataKind,
  hash: string,
  comment: string[],
  statement: string,
  dir = MIGRATIONS,
) {
  const path = join(dir, `${nextVersion(dir)}_${kind}.sql`);
  writeFileSync(
    path,
    [
      ...comment.map((line) => `-- ${line}`.trimEnd()),
      `-- ${MARK[kind]}: ${hash}`,
      "",
      statement,
      "",
    ].join("\n"),
  );
  return path;
}

type Row = Record<string, unknown>;

/** The lists of a catalog, each with what names a row in it. */
const KEYED: Record<string, (row: Row) => string> = {
  challenges: (r) => String(r.id),
  levels: (r) => String(r.id),
  signs: (r) => String(r.code),
  blocks: (r) => `${String(r.level)}/${String(r.id)}`,
  skills: (r) => String(r.id),
};
/** Small lists sent whole every time (the aliases are replaced, not upserted). */
const WHOLE = ["courses", "units", "aliases"];

/**
 * What a catalog migration carries: the small lists whole, and of the rest
 * only the rows that are new or changed since `previous`.
 * `private.catalog_sync` upserts what it is given and never deletes (a row
 * that leaves arrives marked retired), so the database ends up holding
 * `next` exactly as if it had been given all of it.
 */
export function catalogChange(previous: Row, next: Row): Row {
  const change: Row = { hash: next.hash };
  for (const key of WHOLE) change[key] = next[key] ?? [];
  for (const [key, id] of Object.entries(KEYED)) {
    const before = new Map(
      ((previous[key] as Row[] | undefined) ?? []).map((row) => [
        id(row),
        JSON.stringify(row),
      ]),
    );
    change[key] = ((next[key] as Row[] | undefined) ?? []).filter(
      (row) => before.get(id(row)) !== JSON.stringify(row),
    );
  }
  return change;
}

/** The SQL that loads a catalog (or a change to one). */
export function catalogStatement(catalog: unknown) {
  return `select private.catalog_sync($catalog$${JSON.stringify(catalog)}$catalog$::jsonb);`;
}

/** The SQL that loads the notification kinds. */
export function kindsStatement(kinds: unknown) {
  return `select private.notification_kinds_sync($kinds$${JSON.stringify(kinds)}$kinds$::jsonb);`;
}
