/**
 * The score for one passed drive: a number out of 1,000, made from how clean
 * the drive was and how long it took against the task's par time. It is the
 * number a leaderboard will rank on, so it is worked out the same way every
 * time from what is saved with it, and carries a version for the day the sums
 * change.
 *
 * Start at 1,000. Each mistake takes 150, a hint takes 100, and time over par
 * takes up to 400. Nothing is added for beating par, so driving flat out earns
 * nothing: between two equal scores the quicker drive ranks higher.
 *
 * The learner sees it as a percentage, the score over 10, and earns stars
 * from that the way a theory lesson does (owner, 2026-12-03): 3 at 90% and
 * over, 2 at 70%, else 1. The 0 to 1,000 stays underneath, in the events and
 * on the server.
 */
import type { Route } from "@workspace/board-core/network";

import { starsForScore } from "~/lib/lesson/score";

export const SCORE_VERSION = 1;
export const SCORE_MAX = 1000;
const PER_FAULT = 150;
const HINT = 100;
const TIME_MOST = 400;
/** A drive that left the task's route. Shown, never saved. */
export const OFF_ROUTE_SCORE = 50;

/**
 * What par is made of. A careful drive goes at about this many metres a
 * second forward and in reverse, waits this long at each stop line, takes this
 * long to line up in a bay, and this long to set off and to stop in the box.
 */
const PAR = {
  forward: 4,
  reverse: 1.2,
  stopLine: 3,
  bay: 6,
  ends: 4,
} as const;

/** The time a careful drive of this route takes, in seconds. */
export function parSeconds(route: Route, parks: boolean): number {
  let forward = 0;
  let reverse = 0;
  let stops = 0;
  for (const step of route.steps) {
    const length = step.to - step.from;
    if (step.gear === "reverse") reverse += length;
    else forward += length;
    if (step.control === "stop") stops += 1;
  }
  return Math.ceil(
    forward / PAR.forward +
      reverse / PAR.reverse +
      stops * PAR.stopLine +
      (parks ? PAR.bay : 0) +
      PAR.ends,
  );
}

export type ScoreInput = {
  /** Mistakes on this attempt. */
  faults: number;
  hinted: boolean;
  /** How long the drive took, seconds. */
  seconds: number;
  /** The task's par time, seconds. */
  par: number;
};

export function scoreFor({ faults, hinted, seconds, par }: ScoreInput): number {
  const over = par > 0 ? Math.min(1, Math.max(0, (seconds - par) / par)) : 0;
  return Math.max(
    0,
    SCORE_MAX -
      PER_FAULT * faults -
      (hinted ? HINT : 0) -
      Math.round(TIME_MOST * over),
  );
}

/** A saved best: the score, and everything it was worked out from. */
export type BestScore = {
  v: number;
  score: number;
  /** How long the drive took, milliseconds. */
  ms: number;
  par: number;
  faults: number;
  hinted: boolean;
};

/** Is this drive better than the saved one? Higher score, then quicker. */
export function beats(next: BestScore, best: BestScore | undefined): boolean {
  if (!best || best.v !== next.v) return true;
  return (
    next.score > best.score || (next.score === best.score && next.ms < best.ms)
  );
}

/** A drive's score as the learner sees it: out of 100, like a lesson's. */
export function scorePercent(score: number): number {
  return Math.max(0, Math.min(100, Math.round(score / 10)));
}

/**
 * The stars for a passed drive: the lesson's rule on its percentage. Shown
 * the way, it is two at most: the stars are for driving it alone.
 */
export function driveStars(score: number, hinted: boolean): number {
  const stars = starsForScore(scorePercent(score));
  return hinted ? Math.min(2, stars) : stars;
}

/**
 * The stars a drive is heading for, on the clock while it is driven: its
 * mistakes and hint so far. Time over par is only counted at the end.
 */
export function liveStars(faults: number, hinted: boolean): number {
  return driveStars(scoreFor({ faults, hinted, seconds: 0, par: 0 }), hinted);
}

/**
 * What the end card says about the best, as a lesson's does: a new best
 * (higher than the one kept, as a percentage), the best kept, or nothing on
 * a first pass. `before` is the best score before this drive, 0 to 1,000.
 */
export type BestLine =
  | { kind: "first" }
  | { kind: "new"; score: number; was: number }
  | { kind: "kept"; best: number };

export function bestLine(score: number, before: number | null): BestLine {
  if (before === null) return { kind: "first" };
  const now = scorePercent(score);
  const was = scorePercent(before);
  return now > was
    ? { kind: "new", score: now, was }
    : { kind: "kept", best: was };
}

/** The first pass of a task: its score, and when. */
export type FirstScore = { score: number; at: number };

/** What a done level's cover shows, from what is saved about its task. */
export type DriveRecord = {
  stars: number;
  /** The best score, %; null when the best was kept by an older score. */
  best: number | null;
  /** The first pass's score, %, when it was saved. */
  first: number | null;
  /** Times passed, at least 1. */
  times: number;
};

export function driveRecord(
  saved: {
    bestStars: Readonly<Record<string, number>>;
    bestScores?: Readonly<Record<string, BestScore>>;
    firstScores?: Readonly<Record<string, FirstScore>>;
    plays?: Readonly<Record<string, number>>;
  },
  id: string,
): DriveRecord {
  const best = saved.bestScores?.[id];
  const first = saved.firstScores?.[id];
  return {
    stars: Math.max(0, Math.min(3, saved.bestStars[id] ?? 0)),
    best: best && best.v === SCORE_VERSION ? scorePercent(best.score) : null,
    first: first ? scorePercent(first.score) : null,
    times: Math.max(1, saved.plays?.[id] ?? 0),
  };
}
