/**
 * Which board levels need a pass (owner, 2026-12-03, replacing "levels 1
 * to 16" of 2026-11-25). The same shape as theory's free part (chapters 1
 * to 3 and the first lesson of every other chapter):
 *
 * - units 1 and 2 (the board's features, the lanes) are free in full;
 * - the first level of every later unit (the roundabout, routes, parking)
 *   is free, a taste of what the unit teaches;
 * - the mock test gets one free try.
 *
 * Everything else in the course needs full access: a pass of their own or
 * one bought through their driving school (`hasFullAccess`). The paywall is
 * on wherever accounts are (owner, 2026-12-03: no launch switch; a build
 * without accounts has nobody who could pay, `use-paywall.ts`).
 *
 * Left open on purpose: free drive, today's drive (one task a day for all
 * of Kenya), `?learn=1`, the sign pages and the guides. A `?task=` link to
 * a task of a walled level shows the wall (`levelOfTask`).
 *
 * A learner playing on a pass that has ended (owner, 2026-11-30: one
 * progress per pass) sees that progress read-only: every level is walled
 * there, and the free levels stay open on their own progress (`trackEnded`).
 *
 * This only decides; the game asks it before starting a level and the level
 * lists ask it before opening one (the pass page opens instead).
 */
import type { Entitlement } from "~/database/types";
import { hasFullAccess } from "~/lib/auth/entitlement";

import {
  ALL_LEVELS,
  COURSE_LEVELS,
  type Level,
  levelById,
  MOCK_LEVEL_ID,
  UNITS,
} from "./curriculum";

/** The units free in full, counted from the first. */
export const FREE_UNITS = 2;

/** Free tries at the mock test before it needs a pass. */
export const FREE_MOCK_TRIES = 1;

/** The course's units, without the mock test's own. */
export const COURSE_UNITS = UNITS.filter((u) => u.id !== "mock");

/**
 * Free without a pass: every level of the first two units, and a taste of
 * every later one: its opening levels up to and including its first drive,
 * so a free learner drives (and is scored) in each part of the course
 * before a pass is asked for. The mock test is never "free" this way: it
 * has its free try instead (`levelPaywalled`).
 */
export function levelFree(level: Pick<Level, "id" | "unit" | "kind">): boolean {
  if (level.kind === "mock") return false;
  const index = COURSE_UNITS.findIndex((u) => u.id === level.unit);
  if (index < 0) return false;
  if (index < FREE_UNITS) return true;
  const levels = COURSE_UNITS[index]!.levels;
  const firstDrive = levels.findIndex((l) => l.kind === "drive");
  const at = levels.findIndex((l) => l.id === level.id);
  // A unit with no drive keeps only its first level free.
  return at >= 0 && at <= Math.max(0, firstDrive);
}

/** The free levels of the course, in order. */
export const FREE_COURSE_LEVELS: readonly Level[] =
  COURSE_LEVELS.filter(levelFree);

/** The last level of the free units: every level up to it is free. */
export const FREE_RUN_END = COURSE_UNITS[FREE_UNITS - 1]!.levels.at(-1)!.n;

/**
 * @deprecated The free part is no longer "the first N levels" (owner,
 * 2026-12-03). Kept for `/pass`'s lede until it says it with the compare
 * card: the last level of the free units.
 */
export const FREE_LEVELS = FREE_RUN_END;

/** How many levels of a unit are free. */
export function freeInUnit(unitId: string): number {
  return (UNITS.find((u) => u.id === unitId)?.levels ?? []).filter(levelFree)
    .length;
}

/** The level a `?task=` belongs to: the drive level of that challenge. */
export function levelOfTask(
  task: string | null | undefined,
): Level | undefined {
  if (!task) return undefined;
  return ALL_LEVELS.find((l) => l.kind === "drive" && l.challenge === task);
}

/**
 * What the play page asks the paywall about, from its address: `?level=`,
 * a `?task=`'s drive level (today's drive excepted: one task a day for
 * everyone), or the mock test (a round with no task). Free drive and
 * `?learn=1` are never walled.
 */
export function playTarget({
  level,
  task,
  learn,
  free,
  daily,
}: {
  level: string | null;
  task: string | null;
  learn: boolean;
  free: boolean;
  daily: boolean;
}): Level | undefined {
  if (level) return levelById(level);
  if (learn || free) return undefined;
  if (task) return daily ? undefined : levelOfTask(task);
  return MOCK_LEVEL;
}

/** The mock test, as a level. */
export const MOCK_LEVEL = ALL_LEVELS.find((l) => l.id === MOCK_LEVEL_ID)!;

/** The learner is on a pass that has ended: its progress is view only. */
export function trackEnded(entitlement: Entitlement | null): boolean {
  return entitlement !== null && entitlement.writable === false;
}

export function levelPaywalled(
  level: Pick<Level, "id" | "unit" | "kind">,
  entitlement: Entitlement | null,
  { mockTriesUsed = 0 }: { mockTriesUsed?: number } = {},
): boolean {
  if (trackEnded(entitlement)) return true;
  if (hasFullAccess(entitlement)) return false;
  if (level.kind === "mock") return mockTriesUsed >= FREE_MOCK_TRIES;
  return !levelFree(level);
}
