import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  catalogChange,
  jsonHash,
  latestDataHash,
  MIGRATIONS,
  writeDataMigration,
} from "./data-migrations";

const ROOT = join(import.meta.dirname, "..", "..");
const read = (path: string) =>
  JSON.parse(readFileSync(join(ROOT, path), "utf8")) as unknown;

describe("the data the code owns reaches the database as migrations", () => {
  it("the newest catalog migration brings a database to the committed catalog", () => {
    const catalog = read("../../supabase/catalog/catalog.json") as {
      hash: string;
    };
    expect(
      latestDataHash("catalog"),
      "Run npm run catalog:build and commit the migration it writes.",
    ).toBe(catalog.hash);
  });

  it("the newest kinds migration brings a database to the committed kinds", () => {
    const kinds = read("../../supabase/catalog/notification-kinds.json");
    expect(
      latestDataHash("notification_kinds"),
      "Run npm run notifications:build and commit the migration it writes.",
    ).toBe(jsonHash(kinds));
  });

  it("each of them only loads its data (the full seed runs them again)", () => {
    const data = readdirSync(MIGRATIONS).filter((f) =>
      /_(catalog|notification_kinds)\.sql$/.test(f),
    );
    expect(data.length).toBeGreaterThanOrEqual(2);
    for (const file of data) {
      const sql = readFileSync(join(MIGRATIONS, file), "utf8")
        .replace(/^--.*$/gm, "")
        .trim();
      expect(sql, file).toMatch(
        file.endsWith("_catalog.sql")
          ? /^select private\.catalog_sync\(\$catalog\$\{.*\}\$catalog\$::jsonb\);$/s
          : /^select private\.notification_kinds_sync\(\$kinds\$\[.*\]\$kinds\$::jsonb\);$/s,
      );
    }
  });
});

describe("catalogChange", () => {
  const before = {
    hash: "a",
    courses: [{ id: "board" }],
    units: [{ id: "u1" }],
    aliases: [{ alias: "x", level: "l1" }],
    challenges: [],
    levels: [
      { id: "l1", title: "One" },
      { id: "l2", title: "Two" },
    ],
    signs: [{ code: "A.1", name: "A" }],
    blocks: [
      { level: "l1", id: "hook", hash: "1" },
      { level: "l2", id: "hook", hash: "2" },
    ],
    skills: [],
  };

  it("carries the small lists whole and only the rows that changed", () => {
    const after = {
      ...before,
      hash: "b",
      levels: [
        { id: "l1", title: "One" },
        { id: "l2", title: "Two, again" },
        { id: "l3", title: "Three" },
      ],
      blocks: [
        { level: "l1", id: "hook", hash: "1" },
        { level: "l2", id: "hook", hash: "2b" },
      ],
    };
    expect(catalogChange(before, after)).toEqual({
      hash: "b",
      courses: [{ id: "board" }],
      units: [{ id: "u1" }],
      aliases: [{ alias: "x", level: "l1" }],
      challenges: [],
      levels: [
        { id: "l2", title: "Two, again" },
        { id: "l3", title: "Three" },
      ],
      signs: [],
      blocks: [{ level: "l2", id: "hook", hash: "2b" }],
      skills: [],
    });
  });

  it("tells blocks of different lessons apart by their lesson", () => {
    const after = {
      ...before,
      blocks: [
        { level: "l1", id: "hook", hash: "1" },
        { level: "l2", id: "hook", hash: "2" },
        { level: "l3", id: "hook", hash: "1" },
      ],
    };
    expect(catalogChange(before, after).blocks).toEqual([
      { level: "l3", id: "hook", hash: "1" },
    ]);
  });
});

describe("writeDataMigration", () => {
  it("writes after every migration there, and says the hash it brings", () => {
    const dir = mkdtempSync(join(tmpdir(), "data-migrations-"));
    writeFileSync(join(dir, "99991231235959_future.sql"), "select 1;\n");
    const path = writeDataMigration(
      "catalog",
      "abc123",
      ["The catalog."],
      "select 1;",
      dir,
    );
    expect(path.endsWith("99991231235960_catalog.sql")).toBe(true);
    expect(readFileSync(path, "utf8")).toBe(
      "-- The catalog.\n-- catalog-hash: abc123\n\nselect 1;\n",
    );
    expect(latestDataHash("catalog", dir)).toBe("abc123");
    expect(latestDataHash("notification_kinds", dir)).toBeNull();
  });
});
