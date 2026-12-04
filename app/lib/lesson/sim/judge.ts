/**
 * The judges' common words, read off a run as it plays (`live-run.ts`):
 * a crash the moment it happens; a near miss once it is over (the gap has
 * opened again, so it was not the start of a crash), or once someone had
 * to brake in an emergency and came through it.
 */
import type { Crash } from "./drive";
import type { RunSoFar } from "./live-run";

/** A near miss: closer than this, edge to edge (m). */
export const NEAR = 1;
/** An emergency stop: harder than this (m/s²). */
export const EMERGENCY = 4.5;

/** The first crash (with `who` in it, if given). */
export function firstCrash(run: RunSoFar, who?: string): Crash | undefined {
  return who
    ? run.crashes.find((c) => c.a === who || c.b === who)
    : run.crashes[0];
}

/** The close pass, once it is over and was closer than `NEAR`. */
export function closePass(run: RunSoFar): { t: number } | null {
  const close = run.closest;
  if (!close || close.gap >= NEAR || !run.closestPassed) return null;
  return close;
}

/**
 * Someone in `ids` braked harder than an emergency, and has come through
 * it (a breath has passed, or the run is over): when.
 */
export function forcedStop(
  run: RunSoFar,
  ids: readonly string[],
): { t: number } | null {
  const forced = ids
    .map((id) => run.hardest[id])
    .filter((h): h is { brake: number; t: number } =>
      Boolean(h && h.brake > EMERGENCY),
    )
    .sort((p, q) => p.t - q.t)[0];
  if (!forced) return null;
  return run.done || run.t >= forced.t + 0.6 ? forced : null;
}

/**
 * A near miss at its moment: the close pass's, else a forced stop's a beat
 * after it began. Null until one of them is known.
 */
export function nearMissAt(
  run: RunSoFar,
  forcedBy: readonly string[] = [],
): number | null {
  const close = closePass(run);
  if (close) return close.t;
  const forced = forcedBy.length ? forcedStop(run, forcedBy) : null;
  return forced ? forced.t + 0.3 : null;
}
