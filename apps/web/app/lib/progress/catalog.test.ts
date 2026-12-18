import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  roadTestId,
  THEORY_COURSE,
  theoryLessons,
} from "~/content/theory/course";
import { ALL_LEVELS } from "~/lib/board/curriculum";
import { LESSON_BLOCKS } from "~/lib/lesson/lesson-blocks.gen";
import { REVIEW_BLOCKS } from "~/lib/lesson/review-blocks.gen";

import {
  buildCatalog,
  type Catalog,
  lessonBlocks,
  reviewBlocks,
  stableJson,
} from "./catalog-build.server";
import { CATALOG_HASH, LEVEL_REVISIONS } from "./catalog-revisions.gen";

const committed = JSON.parse(
  readFileSync(
    join(import.meta.dirname, "../../../../../supabase/catalog/catalog.json"),
    "utf8",
  ),
) as Catalog;

// Whole-course checks: a second or two alone, longer on a busy machine
// (a pre-push beside other test runs). 30 s, as the database suites.
describe("the course catalog", { timeout: 30_000 }, () => {
  it("matches the code (run `npm run catalog:build` and commit when this fails)", () => {
    expect(buildCatalog(committed, "2026-11-30")).toEqual(committed);
  });

  it("the generated revisions file matches the catalog", () => {
    expect(CATALOG_HASH).toBe(committed.hash);
    const live = committed.levels.filter((l) => !l.retired);
    expect(Object.keys(LEVEL_REVISIONS).sort()).toEqual(
      live.map((l) => l.id).sort(),
    );
    for (const level of live)
      expect(LEVEL_REVISIONS[level.id]).toBe(level.revision);
  });

  it("lists every board level in the code, in order, with its number", () => {
    const live = committed.levels.filter(
      (l) => !l.retired && l.course === "board",
    );
    expect(live.map((l) => [l.id, l.n])).toEqual(
      ALL_LEVELS.map((l) => [l.id, l.n]),
    );
  });

  it("lists every scored theory question for review, as the catalog has them", () => {
    expect(REVIEW_BLOCKS).toEqual(reviewBlocks(committed));
  });

  it("lists every lesson's blocks and weights, as the catalog has them", () => {
    expect(LESSON_BLOCKS).toEqual(lessonBlocks(committed));
  });

  it("lists every theory lesson, with its blocks and the skills they test", () => {
    const lessons = theoryLessons().map(({ lesson }) => lesson.id);
    const live = committed.levels.filter(
      (l) => !l.retired && l.course === "theory",
    );
    expect(live.filter((l) => l.kind === "lesson").map((l) => l.id)).toEqual(
      lessons,
    );
    // Every chapter ends in its road test, after its lessons.
    for (const chapter of THEORY_COURSE.chapters) {
      const inChapter = live.filter((l) => l.unit === chapter.id);
      expect(inChapter.at(-1)).toMatchObject({
        id: roadTestId(chapter),
        kind: "road_test",
      });
    }
    const blocks = committed.blocks ?? [];
    for (const id of lessons) {
      expect(
        blocks.some((b) => b.level === id),
        id,
      ).toBe(true);
    }
    const skills = new Set((committed.skills ?? []).map((k) => k.id));
    for (const block of blocks.filter((b) => !b.retired)) {
      for (const skill of block.skills)
        expect(skills.has(skill), skill).toBe(true);
    }
  });

  it("never lets an alias hide a level that exists", () => {
    const ids = new Set(committed.levels.map((l) => l.id));
    for (const alias of committed.aliases) {
      expect(ids.has(alias.alias)).toBe(false);
      expect(ids.has(alias.level)).toBe(true);
    }
  });

  it("knows every road sign by its code, in at least one trainer", () => {
    expect(committed.signs.length).toBe(145);
    for (const sign of committed.signs)
      expect(sign.pelican ?? sign.signs3d).toBeTruthy();
    expect(new Set(committed.signs.map((s) => s.code)).size).toBe(145);
  });
});

// Whole-course checks: a second or two alone, longer on a busy machine
// (a pre-push beside other test runs). 30 s, as the database suites.
describe("buildCatalog when the course changes", { timeout: 30_000 }, () => {
  it("bumps a level's revision only when what it asks changes", () => {
    const level = committed.levels.find((l) => l.kind === "drive")!;
    const changed: Catalog = {
      ...committed,
      levels: committed.levels.map((l) =>
        l.id === level.id ? { ...l, hash: "different", revision: 4 } : l,
      ),
    };
    const next = buildCatalog(changed, "2026-11-30");
    expect(next.levels.find((l) => l.id === level.id)!.revision).toBe(5);

    const retitled: Catalog = {
      ...committed,
      levels: committed.levels.map((l) =>
        l.id === level.id ? { ...l, title: "An old title", revision: 4 } : l,
      ),
    };
    expect(
      buildCatalog(retitled, "2026-11-30").levels.find(
        (l) => l.id === level.id,
      )!.revision,
    ).toBe(4);
  });

  it("keeps a level that left the code, retired on the day it left", () => {
    const gone = {
      ...committed.levels[0]!,
      id: "a-level-since-removed",
      revision: 2,
    };
    const before: Catalog = {
      ...committed,
      levels: [...committed.levels, gone],
    };
    const next = buildCatalog(before, "2026-12-01");
    expect(next.levels.find((l) => l.id === gone.id)).toMatchObject({
      revision: 2,
      retired: "2026-12-01",
    });
    // Built again later, it keeps the day it first left.
    const later = buildCatalog(next, "2027-01-15");
    expect(later.levels.find((l) => l.id === gone.id)!.retired).toBe(
      "2026-12-01",
    );
  });

  it("brings a retired level back to life when it returns to the code", () => {
    const first = committed.levels[0]!;
    const before: Catalog = {
      ...committed,
      levels: committed.levels.map((l) =>
        l.id === first.id ? { ...l, retired: "2026-11-01" } : l,
      ),
    };
    expect(
      buildCatalog(before, "2026-11-30").levels.find((l) => l.id === first.id)!
        .retired,
    ).toBeUndefined();
  });

  it("starts every level at revision 1 with no catalog before it", () => {
    const fresh = buildCatalog(null, "2026-11-30");
    expect(fresh.levels.every((l) => l.revision === 1)).toBe(true);
  });
});

describe("stableJson", () => {
  it("writes the same text whatever the key order", () => {
    expect(stableJson({ b: 1, a: [{ d: 2, c: 3 }] })).toBe(
      stableJson({ a: [{ c: 3, d: 2 }], b: 1 }),
    );
  });
});
