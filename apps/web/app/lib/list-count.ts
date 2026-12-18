/**
 * Counts for long lists (owner, 2026-12-06): the console's lists stop
 * counting at COUNT_CAP, answering one more when there are more, so a count
 * never reads a whole table. "Over 10,000 learners" past it.
 */
import { plural } from "~/lib/progress/format";

export const COUNT_CAP = 10_000;

export type CappedCount = { total: number; capped: boolean };

/** The database's count (at most COUNT_CAP + 1) as a total and a flag. */
export function capCount(counted: number): CappedCount {
  return {
    total: Math.min(counted, COUNT_CAP),
    capped: counted > COUNT_CAP,
  };
}

export function countLabel(
  { total, capped }: CappedCount,
  one: string,
  many = `${one}s`,
): string {
  return capped
    ? `Over ${total.toLocaleString("en-KE")} ${many}`
    : plural(total, one, many);
}
