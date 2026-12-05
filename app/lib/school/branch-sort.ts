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

/**
 * The branches the read will list (open ones, and a closed one with students
 * still on it), from the dashboard's frame: what `school_branch_compare`
 * keeps, so the waiting table has the loaded one's rows.
 */
export function comparedBranches(
  branches: { id: string; name: string; is_active: boolean }[],
  studentBranchIds: (string | null)[],
) {
  const peopled = new Set(studentBranchIds);
  return branches
    .filter((b) => b.is_active || peopled.has(b.id))
    .sort((a, b) => a.name.localeCompare(b.name));
}
