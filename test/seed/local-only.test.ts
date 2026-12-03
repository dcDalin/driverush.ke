/**
 * Seeds are local only (thinkrush `seed-list-is-local-only`). `supabase db
 * reset` runs exactly one SQL seed, and that file refuses to write unless
 * private.is_local_stack(); the TypeScript seed (seed/) only knows loopback
 * addresses. The repo is public, so no seed may carry a real address either:
 * every email in seed/ and supabase/seeds/ ends in .test, and the owner's own
 * su comes from SEED_SU_EMAIL in the gitignored .env.local.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const ROOT = join(import.meta.dirname, "..", "..");

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (name === ".snaplet" || name === "node_modules") return [];
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesUnder(path) : [path];
  });
}

const read = (path: string) => readFileSync(join(ROOT, path), "utf8");

const SEED_FILES = [
  ...filesUnder(join(ROOT, "seed")),
  ...filesUnder(join(ROOT, "supabase", "seeds")),
];

describe("seeds stay local", () => {
  it("db reset runs only the two catalogues and local_demo.sql", () => {
    const config = read("supabase/config.toml");
    const block = config.slice(config.indexOf("[db.seed]"));
    const paths = block.match(/sql_paths\s*=\s*\[([^\]]*)\]/)?.[1];
    expect(paths?.split(",").map((p) => p.trim().replace(/"/g, ""))).toEqual([
      "./seeds/catalog.sql",
      "./seeds/notification_kinds.sql",
      "./seeds/local_demo.sql",
    ]);
  });

  it("notification_kinds.sql only loads the kinds (safe on any database)", () => {
    const sql = read("supabase/seeds/notification_kinds.sql")
      .replace(/--.*$/gm, "")
      .trim();
    expect(sql).toMatch(
      /^select private\.notification_kinds_sync\(\$kinds\$\[.*\]\$kinds\$::jsonb\);$/s,
    );
  });

  it("catalog.sql only loads the course catalog (safe on any database)", () => {
    const sql = read("supabase/seeds/catalog.sql")
      .replace(/--.*$/gm, "")
      .trim();
    expect(sql).toMatch(
      /^select private\.catalog_sync\(\$catalog\$\{.*\}\$catalog\$::jsonb\);$/s,
    );
  });

  it("local_demo.sql checks is_local_stack before it writes anything", () => {
    const sql = read("supabase/seeds/local_demo.sql").replace(/--.*$/gm, "");
    const doBlock = sql.indexOf("do $$");
    expect(doBlock).toBeGreaterThan(-1);
    // Before the block: only pg_temp helpers (gone when the session ends).
    const before = sql.slice(0, doBlock);
    const topLevel = before.replace(/\$\$[\s\S]*?\$\$/g, "$$$$");
    for (const statement of topLevel
      .split(";")
      .map((s) => s.trim())
      .filter(Boolean)) {
      expect(statement).toMatch(/^create function pg_temp\./);
    }
    const body = sql
      .slice(sql.indexOf("begin", doBlock) + "begin".length)
      .trim();
    expect(body).toMatch(/^if not private\.is_local_stack\(\) then/);
  });

  it("the TypeScript seed knows only loopback addresses", () => {
    // The code that connects. `src/data/` is content (the schools' public
    // sites), and `livery-publish.ts` and `promo-publish.ts` reach a hosted
    // project only with --hosted, from env values, after you type the slug.
    // `src/promo-art.ts` draws pictures: its only URL is SVG's namespace.
    const seedCode = SEED_FILES.filter(
      (f) =>
        f.endsWith(".ts") &&
        !f.endsWith("livery-publish.ts") &&
        !f.endsWith("promo-publish.ts") &&
        !f.endsWith("promo-art.ts") &&
        !f.includes(join("seed", "fixtures")) &&
        !f.includes(join("seed", "src", "data")),
    );
    const urls = seedCode.flatMap(
      (f) =>
        readFileSync(f, "utf8").match(
          /\b(?:https?|postgres(?:ql)?):\/\/[^\s"'`]+/g,
        ) ?? [],
    );
    expect(urls.length).toBeGreaterThan(0);
    for (const url of urls) {
      expect(new URL(url).hostname, url).toMatch(
        /^(127\.0\.0\.1|localhost|\[::1\])$/,
      );
    }
  });

  it("no committed seed carries a real email address", () => {
    const text = SEED_FILES.filter((f) => /\.(ts|sql|json|md)$/.test(f));
    const outside = text.flatMap((f) =>
      (
        readFileSync(f, "utf8").match(/[\w.+-]+@(?:[\w-]+\.)+[a-z]{2,}\b/gi) ??
        []
      )
        .filter((email) => !email.endsWith(".test"))
        .map((email) => `${f}: ${email}`),
    );
    expect(outside).toEqual([]);
  });
});
