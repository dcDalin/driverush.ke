/**
 * `npm run catalog:build`: writes the course catalog from the code
 * (`app/lib/progress/catalog-build.server.ts`), next to the last one
 * committed, so revisions and retirements carry over:
 *
 *   supabase/catalog/catalog.json              the catalog (committed)
 *   supabase/seeds/catalog.sql                 loads it on `db:reset`
 *   app/lib/progress/catalog-revisions.gen.ts  each level's revision, for events
 *   app/lib/lesson/review-blocks.gen.ts        the questions a review may ask
 *   app/lib/lesson/lesson-blocks.gen.ts        each lesson's blocks and weights
 *
 * Run it after changing a level, a driving task or a sign, and commit all
 * three. `catalog.test.ts` fails until you do.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import {
  buildCatalog,
  type Catalog,
  lessonBlocks,
  reviewBlocks,
} from "../app/lib/progress/catalog-build.server";

const root = join(import.meta.dirname, "..");
const jsonPath = join(root, "supabase/catalog/catalog.json");
const previous: Catalog | null = existsSync(jsonPath)
  ? (JSON.parse(readFileSync(jsonPath, "utf8")) as Catalog)
  : null;

const catalog = buildCatalog(previous);
writeFileSync(jsonPath, `${JSON.stringify(catalog, null, 2)}\n`);

const quote = "$catalog$";
writeFileSync(
  join(root, "supabase/seeds/catalog.sql"),
  [
    "-- The course catalog (supabase/catalog/catalog.json), loaded on every",
    "-- `db:reset` before the demo people. Written by `npm run catalog:build`;",
    "-- never edit by hand. Hosted projects get it from the deploy workflow.",
    `select private.catalog_sync(${quote}${JSON.stringify(catalog)}${quote}::jsonb);`,
    "",
  ].join("\n"),
);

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
