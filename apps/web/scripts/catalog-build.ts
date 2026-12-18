/**
 * `npm run catalog:build`: writes the course catalog from the code
 * (`app/lib/progress/catalog-build.server.ts`), next to the last one
 * committed, so revisions and retirements carry over:
 *
 *   supabase/catalog/catalog.json              the catalog (committed)
 *   supabase/migrations/<version>_catalog.sql  what changed, when it did
 *                                              (scripts/lib/data-migrations.ts)
 *   app/lib/progress/catalog-revisions.gen.ts  each level's revision, for events
 *   app/lib/lesson/review-blocks.gen.ts        the questions a review may ask
 *   app/lib/lesson/lesson-blocks.gen.ts        each lesson's blocks and weights
 *
 * Run it after changing a level, a driving task or a sign, and commit what
 * it writes. `catalog.test.ts` and `data-migrations.test.ts` fail until you
 * do. Supabase's GitHub integration applies the migration on the push to
 * `main`; no build writes to the database (owner, 2026-12-09).
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import {
  buildCatalog,
  type Catalog,
  lessonBlocks,
  reviewBlocks,
} from "../app/lib/progress/catalog-build.server";
import {
  catalogChange,
  catalogStatement,
  latestDataHash,
  writeDataMigration,
} from "./lib/data-migrations";

const root = join(import.meta.dirname, "..");
const jsonPath = join(root, "../../supabase/catalog/catalog.json");
const previous: Catalog | null = existsSync(jsonPath)
  ? (JSON.parse(readFileSync(jsonPath, "utf8")) as Catalog)
  : null;

const catalog = buildCatalog(previous);
writeFileSync(jsonPath, `${JSON.stringify(catalog, null, 2)}\n`);

// A migration when the catalog changed: only what changed since the one the
// newest migration brings, or all of it when there is none to go from.
const applied = latestDataHash("catalog");
if (applied !== catalog.hash) {
  const from = previous && previous.hash === applied ? previous : null;
  const path = writeDataMigration(
    "catalog",
    catalog.hash,
    [
      `The course catalog ${catalog.hash}${from ? `, changed since ${from.hash}` : ", whole"}.`,
      "Written by `npm run catalog:build`; never edit by hand.",
    ],
    catalogStatement(catalogChange(from ?? {}, catalog)),
  );
  console.log(`Wrote ${path.slice(root.length + 1)}.`);
}

const revisions = Object.fromEntries(
  catalog.levels.filter((l) => !l.retired).map((l) => [l.id, l.revision]),
);
writeFileSync(
  join(root, "app/lib/progress/catalog-revisions.gen.ts"),
  [
    "// Written by `npm run catalog:build` from supabase/catalog/catalog.json.",
    "// Each level's revision, sent with its events. Never edit by hand.",
    `export const CATALOG_HASH = ${JSON.stringify(catalog.hash)};`,
    "",
    `export const LEVEL_REVISIONS: Readonly<Record<string, number>> = ${JSON.stringify(revisions, null, 2)};`,
    "",
  ].join("\n"),
);

// Every theory question a review may ask: scored, live blocks, with what a
// session needs to play them (`app/lib/lesson/review.ts`).
writeFileSync(
  join(root, "app/lib/lesson/review-blocks.gen.ts"),
  [
    "// Written by `npm run catalog:build` from supabase/catalog/catalog.json.",
    "// Every theory question a review may ask. Never edit by hand.",
    'import type { ReviewBlock } from "./review";',
    "",
    `export const REVIEW_BLOCKS: readonly ReviewBlock[] = ${JSON.stringify(
      reviewBlocks(catalog),
      null,
      2,
    )};`,
    "",
  ].join("\n"),
);

// Every lesson's blocks (id, words' hash, weight), so the phone counts how
// far through a lesson a learner is as the database does
// (`app/lib/lesson/course-progress.ts`).
writeFileSync(
  join(root, "app/lib/lesson/lesson-blocks.gen.ts"),
  [
    "// Written by `npm run catalog:build` from supabase/catalog/catalog.json.",
    "// Every live lesson's blocks: id, words' hash, weight. Never edit by hand.",
    "export type LessonBlock = { id: string; hash: string; weight: number };",
    "",
    `export const LESSON_BLOCKS: Readonly<Record<string, readonly LessonBlock[]>> = ${JSON.stringify(
      lessonBlocks(catalog),
      null,
      2,
    )};`,
    "",
  ].join("\n"),
);

console.log(
  `Catalog ${catalog.hash}: ${catalog.levels.length} levels, ${catalog.challenges.length} tasks, ${catalog.signs.length} signs, ${catalog.aliases.length} aliases.`,
);
