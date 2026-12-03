/**
 * The course map's sums (`/learn`): one list of everything a learner can
 * study (the board's levels, theory's lessons and road tests), what is done,
 * and what is left free or with a pass. Pure, so the page and its tests
 * agree.
 */
import type { CourseProgress } from "~/lib/board/curriculum";

/** One thing on the map: done or not, and free without a pass or not. */
export type MapItem = { done: boolean; free: boolean };

export type MapTotals = {
  done: number;
  /** Not done, and free. */
  freeLeft: number;
  /** Not done, and needs a pass (for a learner without one). */
  passLeft: number;
  total: number;
};

export function mapTotals(items: readonly MapItem[]): MapTotals {
  let done = 0;
  let freeLeft = 0;
  let passLeft = 0;
  for (const item of items) {
    if (item.done) done += 1;
    else if (item.free) freeLeft += 1;
    else passLeft += 1;
  }
  return { done, freeLeft, passLeft, total: items.length };
}

/**
 * The line at the top: "You've done 14 · 52 more with a pass", or with a
 * pass (or no paywall) "You've done 14 · 52 to go".
 */
export function totalsLine(totals: MapTotals, walled: boolean): string {
  const first =
    totals.done > 0 ? `You've done ${totals.done}` : "Nothing done yet";
  if (totals.done === totals.total) return `You've done all ${totals.total}`;
  if (!walled) return `${first} · ${totals.total - totals.done} to go`;
  if (totals.passLeft === 0) return `${first} · ${totals.freeLeft} to go`;
  return totals.freeLeft > 0
    ? `${first} · ${totals.freeLeft} free to go · ${totals.passLeft} more with a pass`
    : `${first} · ${totals.passLeft} more with a pass`;
}

/** A drive's best score as the learner sees it: out of 100 (score / 10). */
export function bestPercent(
  saved: Pick<CourseProgress, "bestScores"> | null,
  challenge: string,
): number | null {
  const score = saved?.bestScores?.[challenge]?.score;
  return typeof score === "number" && Number.isFinite(score)
    ? Math.max(0, Math.min(100, Math.round(score / 10)))
    : null;
}
