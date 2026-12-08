/**
 * The hosted project's API loads pg_safeupdate: an UPDATE or DELETE without
 * a WHERE is refused there, even inside a function called over the API
 * (the catalog push failed on one on 2026-12-08). The local stack does not
 * load it, so this test reads every schema file for one instead. Write
 * `where true` only if every row is really meant.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const SCHEMAS = join(import.meta.dirname, "../supabase/schemas");

function sqlFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sqlFiles(path);
    return entry.name.endsWith(".sql") ? [path] : [];
  });
}

/** Comments out, so a word in one is never read as SQL. */
function code(sql: string) {
  return sql.replace(/--[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
}

const STATEMENT =
  /\b(update\s+(?:only\s+)?[\w."]+(?:\s+(?:as\s+)?\w+)?\s+set\b|delete\s+from\s+(?:only\s+)?[\w."]+)[^;]*;/gi;

export function unguarded(sql: string): string[] {
  const text = code(sql);
  const found: string[] = [];
  for (const match of text.matchAll(STATEMENT)) {
    const before = text.slice(Math.max(0, match.index - 12), match.index);
    if (/\bdo\s*$/i.test(before)) continue; // on conflict ... do update set
    if (!/\bwhere\b/i.test(match[0]))
      found.push(match[0].replace(/\s+/g, " ").slice(0, 120));
  }
  return found;
}

describe("schema statements under pg_safeupdate", () => {
  it("finds an UPDATE or DELETE without WHERE, and passes the guarded ones", () => {
    expect(unguarded("update public.t set a = 1;")).toHaveLength(1);
    expect(unguarded("delete from public.t;")).toHaveLength(1);
    expect(unguarded("update public.t set a = 1 where b;")).toEqual([]);
    expect(
      unguarded(
        "insert into t values (1) on conflict (id) do update set a = 1;",
      ),
    ).toEqual([]);
  });

  it("no schema file has one", () => {
    const offenders = sqlFiles(SCHEMAS).flatMap((file) =>
      unguarded(readFileSync(file, "utf8")).map(
        (statement) => `${file.slice(SCHEMAS.length + 1)}: ${statement}`,
      ),
    );
    expect(offenders).toEqual([]);
  });
});
