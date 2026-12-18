/**
 * Which branch a form starts on (owner, 2026-11-30): an admin works for the
 * whole school, but the owner assigned them to a branch, so adding or moving
 * a student starts there. The owner (and staff) start on the school's first
 * open branch.
 */
type BranchLike = { id: string; name: string; is_active: boolean };

const byName = (a: BranchLike, b: BranchLike) =>
  a.name.localeCompare(b.name, "en", { sensitivity: "base" });

/**
 * The admin's first open assigned branch by name; with none open (or none
 * assigned), the school's first open branch; with no open branch, null.
 */
export function defaultBranchId(
  branches: readonly BranchLike[],
  assignedIds: readonly string[],
): string | null {
  const open = branches.filter((b) => b.is_active).sort(byName);
  const assigned = open.find((b) => assignedIds.includes(b.id));
  return (assigned ?? open[0])?.id ?? null;
}

/** Open branches with the default first, then by name: the order a picker lists them in. */
export function branchChoices<T extends BranchLike>(
  branches: readonly T[],
  defaultId: string | null,
  except?: string,
): T[] {
  return branches
    .filter((b) => b.is_active && b.id !== except)
    .sort((a, b) =>
      a.id === defaultId ? -1 : b.id === defaultId ? 1 : byName(a, b),
    );
}

/**
 * A branch filter's choices: every branch of the school (open or not, since
 * students stay in a closed one), the viewer's own first and marked.
 */
export function branchFilterOptions(
  branches: readonly BranchLike[],
  assignedIds: readonly string[],
  allValue: string,
): { value: string; label: string }[] {
  const mine = (b: BranchLike) => assignedIds.includes(b.id);
  const sorted = [...branches].sort((a, b) =>
    mine(a) === mine(b) ? byName(a, b) : mine(a) ? -1 : 1,
  );
  return [
    { value: allValue, label: "All branches" },
    ...sorted.map((b) => ({
      value: b.id,
      label: mine(b) ? `${b.name} (your branch)` : b.name,
    })),
  ];
}
