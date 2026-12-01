/**
 * Following distance, as lesson 6.3 teaches it (handbook unit 10): the gap
 * to the vehicle in front is counted in seconds from a landmark. The
 * handbook says to keep approximately four seconds (p. 44), and gives the
 * 4-second rule as the minimum in adverse weather such as rain or fog
 * (p. 43).
 *
 * The lab's challenge drops something still onto the road where the lorry
 * was: the car then needs its whole stopping distance (`stopping.ts`, an
 * illustration) inside the gap. Counted in seconds, the gap is the same
 * rule at any speed, which is the point of counting.
 */
import { stoppingDistance, type Surface } from "./stopping";

/** The gap the handbook asks for, in seconds. */
export const RULE_SECONDS = 4;

/** The speed of both vehicles in the lab. */
export const FOLLOW_KMH = 80;

/** The gaps the lab's slider offers, in seconds. */
export const GAPS = [1, 2, 3, 4, 5, 6] as const;

/** The road between the two vehicles, in metres. */
export function gapMetres(seconds: number, kmh: number = FOLLOW_KMH): number {
  return (kmh / 3.6) * seconds;
}

/** A count of this many seconds: the rule's gap, or too close. */
export function gapVerdict(seconds: number): "safe" | "close" {
  return seconds >= RULE_SECONDS ? "safe" : "close";
}

/** Something still lands on the road where the lorry was. Does the car stop? */
export function stopsInGap(
  seconds: number,
  surface: Surface,
  kmh: number = FOLLOW_KMH,
): boolean {
  return stoppingDistance(kmh, surface).total < gapMetres(seconds, kmh);
}

/** The smallest of the lab's gaps that stops in time, if any. */
export function smallestSafeGap(
  surface: Surface,
  kmh: number = FOLLOW_KMH,
): number | null {
  return GAPS.find((g) => stopsInGap(g, surface, kmh)) ?? null;
}
