/**
 * Where a nudge's button lands (owner, 2026-12-12: the button drops the
 * learner into the exact thing to do, never a paywall). The emails link to
 * `/go/drive` and `/go/redo` (`notify_nudges`); the route decides here, at
 * the tap, from the learner's own progress, so a link sent at 19:00 still
 * lands right after a drive at 20:00.
 *
 *   - drive: the next level of the board course, the one the Start button
 *     opens (`useCourseStart`); when that level needs a pass the learner has
 *     not got, today's drive (free for everyone) instead.
 *   - redo: the driven level with the most points still to win (a task's
 *     points rise only by beating its best, `learner_points`), so a redo
 *     climbs the board; `?id=` pins the level an email named. With nothing
 *     to redo, the drive.
 *
 * `?nudge=<kind>&ch=<channel>` rides through to the page it lands on, where
 * the root counts the open (`useNudgeOpened`) and takes them off.
 */
import type { Entitlement } from "~/database/types";
import {
  COURSE_LEVELS,
  type CourseProgress,
  type Level,
  levelById,
  levelDone,
  nextLevel,
} from "~/lib/board/curriculum";
import { levelPaywalled } from "~/lib/board/paywall";
import { levelHref } from "~/lib/board-guides";
import { dailyDriveHref, dailyDriveId, kenyaDay } from "~/lib/daily-drive";

import { NUDGE_PARAMS } from "./params";

/** The best score a driving task can have. */
export const TOP_SCORE = 1000;

type Learner = {
  board: CourseProgress | null;
  entitlement: Entitlement | null;
};

const EMPTY: CourseProgress = { learned: [], bestStars: {} };

/**
 * Open without a pass? The mock counts as walled: its one free try may be
 * spent, and a nudge must never land on a paywall.
 */
function open(level: Level, entitlement: Entitlement | null): boolean {
  return !levelPaywalled(level, entitlement, { mockTriesUsed: Infinity });
}

/** Today's drive: one task a day, free for everyone. */
export function todaysDriveHref(now = Date.now()): string {
  return dailyDriveHref(dailyDriveId(kenyaDay(now)));
}

export function goDriveHref(
  { board, entitlement }: Learner,
  now = Date.now(),
): string {
  const next = nextLevel(board ?? EMPTY);
  if (open(next, entitlement)) {
    return next.kind === "mock" ? "/model-town-board/play" : levelHref(next.id);
  }
  return todaysDriveHref(now);
}

/** The driven level a redo wins the most points on, if any. */
export function redoLevel({ board, entitlement }: Learner): Level | null {
  if (!board) return null;
  let pick: { level: Level; left: number } | null = null;
  for (const level of COURSE_LEVELS) {
    if (level.kind !== "drive" || !levelDone(level, board)) continue;
    if (!open(level, entitlement)) continue;
    const best = board.bestScores?.[level.challenge]?.score ?? 0;
    const left = TOP_SCORE - best;
    // The first of equals: the earliest level, the one learnt longest ago.
    if (left > 0 && (!pick || left > pick.left)) pick = { level, left };
  }
  return pick?.level ?? null;
}

export function goRedoHref(
  learner: Learner,
  pin: string | null,
  now = Date.now(),
): string {
  const pinned = levelById(pin);
  if (pinned && pinned.kind !== "mock" && open(pinned, learner.entitlement)) {
    return levelHref(pinned.id);
  }
  const level = redoLevel(learner);
  return level ? levelHref(level.id) : goDriveHref(learner, now);
}

/** `href` with the nudge's own parameters from `from` added. */
export function withNudgeParams(href: string, from: URLSearchParams): string {
  const [path, query = ""] = href.split("?") as [string, string?];
  const out = new URLSearchParams(query);
  for (const key of NUDGE_PARAMS) {
    const value = from.get(key);
    if (value) out.set(key, value.slice(0, 40));
  }
  const search = out.toString();
  return search ? `${path}?${search}` : path;
}
