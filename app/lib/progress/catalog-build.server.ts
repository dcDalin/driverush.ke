/**
 * The course catalog the database keeps (owner, 2026-11-30): every course,
 * unit, level, driving task and road sign, built from the code that defines
 * them, so learners' progress can be stored and counted per level while the
 * course keeps changing.
 *
 * `buildCatalog(previous)` takes the catalog last committed
 * (`supabase/catalog/catalog.json`) and returns the next one:
 *
 *   - a level's `revision` goes up only when what is taught or driven changes
 *     (its content hash), never for a new title or note;
 *   - a level, task, unit or sign that left the code stays, marked `retired`
 *     with the day it left, so progress on it is never lost;
 *   - every id a level had before (`formerly`) becomes an alias.
 *
 * `npm run catalog:build` writes it; the deploy and the seeds push it to the
 * database (`private.catalog_sync`); `catalog.test.ts` fails when the code and
 * the committed catalog differ.
 */
import { createHash } from "node:crypto";

import signs3d from "~/data/road-signs-3d.json";
import pelican from "~/data/road-signs-pelican.json";
import { BOARD_CHALLENGES, type BoardChallenge } from "~/lib/board/challenges";
import { formerIds, type Level, UNITS } from "~/lib/board/curriculum";
import { routeDemoById } from "~/lib/board/route-demos";

export type CatalogCourse = { id: string; title: string; position: number };
export type CatalogUnit = {
  id: string;
  course: string;
  title: string;
  position: number;
  retired?: string;
};
export type CatalogChallenge = {
  id: string;
  title: string;
  kind: "turn" | "route";
  hash: string;
  retired?: string;
};
export type CatalogLevel = {
  id: string;
  course: string;
  unit: string;
  n: number;
  position: number;
  kind: Level["kind"];
  title: string;
  difficulty: string;
  challenge: string | null;
  /** A watch level's route demo (`route-demos.ts`). Kept as `lesson`, the
   * name `catalog_levels.lesson_id` was given before theory lessons existed. */
  lesson: string | null;
  revision: number;
  hash: string;
  retired?: string;
};
export type CatalogAlias = { alias: string; level: string };
export type CatalogSign = {
  code: string;
  name: string;
  category: string;
  pelican: string | null;
  signs3d: string | null;
  retired?: string;
};
export type Catalog = {
  hash: string;
  courses: CatalogCourse[];
  units: CatalogUnit[];
  challenges: CatalogChallenge[];
  levels: CatalogLevel[];
  aliases: CatalogAlias[];
  signs: CatalogSign[];
};

/** JSON with its keys sorted, so the same content always hashes the same. */
export function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableJson(v)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

const hashOf = (value: unknown) =>
  createHash("sha256").update(stableJson(value)).digest("hex").slice(0, 16);

/**
 * What a driving task asks of the learner: everything but its words. A route
 * task's demo is hashed under its old key, `lesson`, so renaming the field
 * changed no task's hash and no level's revision.
 */
function challengeMaterial(challenge: BoardChallenge) {
  const { title: _title, prompt: _prompt, ...rest } = challenge;
  if (!("demo" in rest)) return rest;
  const { demo, ...others } = rest;
  return { ...others, lesson: demo };
}

/** What a level teaches or asks: its kind and what it points at, never its words. */
function levelMaterial(level: Level) {
  switch (level.kind) {
    case "drive": {
      const challenge = BOARD_CHALLENGES.find((c) => c.id === level.challenge);
      return {
        kind: level.kind,
        challenge: level.challenge,
        task: challenge ? challengeMaterial(challenge) : null,
      };
    }
    case "watch": {
      // Hashed under the old key, `lesson`, so revisions did not move.
      const demo = routeDemoById(level.demo);
      return {
        kind: level.kind,
        lesson: level.demo,
        route: demo
          ? {
              from: demo.from,
              to: demo.to,
              arrive: demo.arrive,
              block: demo.block,
            }
          : null,
      };
    }
    case "slides":
      return { kind: level.kind, slides: level.slides };
    case "lanes":
      return { kind: level.kind, arm: level.arm, lanes: level.lanes };
    default:
      return { kind: level.kind };
  }
}

const COURSES: CatalogCourse[] = [
  { id: "board", title: "Model Town Board", position: 1 },
];

/** Keeps what left the code, marked retired on `today` (or the day it first left). */
function withRetired<T extends { retired?: string }>(
  current: T[],
  previous: T[] | undefined,
  key: (item: T) => string,
  today: string,
): T[] {
  const live = new Set(current.map(key));
  const gone = (previous ?? [])
    .filter((item) => !live.has(key(item)))
    .map((item) => ({ ...item, retired: item.retired ?? today }));
  return [...current, ...gone];
}

export function buildCatalog(
  previous: Catalog | null,
  today: string = new Date().toISOString().slice(0, 10),
): Omit<Catalog, "hash"> & { hash: string } {
  const prevLevel = new Map((previous?.levels ?? []).map((l) => [l.id, l]));

  const units: CatalogUnit[] = UNITS.map((unit, i) => ({
    id: unit.id,
    course: "board",
    title: unit.title,
    position: i + 1,
  }));

  const challenges: CatalogChallenge[] = BOARD_CHALLENGES.map((c) => ({
    id: c.id,
    title: c.title,
    kind: "demo" in c ? ("route" as const) : ("turn" as const),
    hash: hashOf(challengeMaterial(c)),
  }));

  let position = 0;
  const levels: CatalogLevel[] = UNITS.flatMap((unit) =>
    unit.levels.map((level) => {
      const hash = hashOf(levelMaterial(level));
      const before = prevLevel.get(level.id);
      const revision = !before
        ? 1
        : before.hash === hash
          ? before.revision
          : before.revision + 1;
      return {
        id: level.id,
        course: "board",
        unit: unit.id,
        n: level.n,
        position: ++position,
        kind: level.kind,
        title: level.title,
        difficulty: level.difficulty,
        challenge: level.kind === "drive" ? level.challenge : null,
        lesson: level.kind === "watch" ? level.demo : null,
        revision,
        hash,
      };
    }),
  );

  const aliases: CatalogAlias[] = UNITS.flatMap((unit) =>
    unit.levels.flatMap((level) =>
      formerIds(level).map((alias) => ({ alias, level: level.id })),
    ),
  );

  const byCode = new Map<string, CatalogSign>();
  for (const region of pelican.regions) {
    byCode.set(region.code, {
      code: region.code,
      name: region.name,
      category: region.category,
      pelican: region.id,
      signs3d: null,
    });
  }
  for (const sign of signs3d.signs) {
    const known = byCode.get(sign.code);
    if (known) known.signs3d = sign.id;
    else
      byCode.set(sign.code, {
        code: sign.code,
        name: sign.name,
        category: sign.category,
        pelican: null,
        signs3d: sign.id,
      });
  }
  const signs = [...byCode.values()].sort((a, b) =>
    a.code < b.code ? -1 : a.code > b.code ? 1 : 0,
  );

  const body = {
    courses: COURSES,
    units: withRetired(units, previous?.units, (u) => u.id, today),
    challenges: withRetired(
      challenges,
      previous?.challenges,
      (c) => c.id,
      today,
    ),
    levels: withRetired(levels, previous?.levels, (l) => l.id, today),
    aliases,
    signs: withRetired(signs, previous?.signs, (s) => s.code, today),
  };
  return { hash: hashOf(body), ...body };
}
