/**
 * The order of "Branches side by side" (`components/school/branch-compare.tsx`):
 * a column, the most first, then the name A to Z; or the name alone.
 */
import type { BranchCompareRow } from "~/database/schools/reports";

export const BRANCH_SORTS = [
  "name",
  "students",
  "active_week",
  "avg_readiness",
  "theory_score",
  "ready",
  "passes",
  "earned_kes",
] as const;
export type BranchSort = (typeof BRANCH_SORTS)[number];

/** The rows in the asked order: the most first, then by name. */
export function sortBranches(
  rows: BranchCompareRow[],
  by: BranchSort,
): BranchCompareRow[] {
  const byName = (a: BranchCompareRow, b: BranchCompareRow) =>
    a.name.localeCompare(b.name);
  if (by === "name") return [...rows].sort(byName);
  return [...rows].sort(
    (a, b) => (b[by] ?? -1) - (a[by] ?? -1) || byName(a, b),
  );
}
