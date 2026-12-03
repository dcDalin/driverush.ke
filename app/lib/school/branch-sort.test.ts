import { describe, expect, it } from "vitest";

import type { BranchCompareRow } from "~/database/schools/reports";

import { sortBranches } from "./branch-sort";

const row = (
  name: string,
  figures: Partial<BranchCompareRow>,
): BranchCompareRow => ({
  branch_id: name,
  name,
  is_active: true,
  students: 0,
  active_week: 0,
  avg_readiness: 0,
  theory_score: null,
  ready: 0,
  passes: 0,
  sold_kes: null,
  earned_kes: null,
  ...figures,
});

const rows = [
  row("Westlands", { students: 3, theory_score: 80, earned_kes: 400 }),
  row("CBD", { students: 7, theory_score: null, earned_kes: 1200 }),
  row("Donholm", { students: 3, theory_score: 90 }),
];

describe("branches side by side", () => {
  it("sorts by name, A to Z", () => {
    expect(sortBranches(rows, "name").map((r) => r.name)).toEqual([
      "CBD",
      "Donholm",
      "Westlands",
    ]);
  });

  it("sorts by a figure, the most first, a tie by name", () => {
    expect(sortBranches(rows, "students").map((r) => r.name)).toEqual([
      "CBD",
      "Donholm",
      "Westlands",
    ]);
  });

  it("puts a branch with no figure last", () => {
    expect(sortBranches(rows, "theory_score").map((r) => r.name)).toEqual([
      "Donholm",
      "Westlands",
      "CBD",
    ]);
    expect(sortBranches(rows, "earned_kes").map((r) => r.name)).toEqual([
      "CBD",
      "Westlands",
      "Donholm",
    ]);
  });

  it("leaves the rows it was given alone", () => {
    sortBranches(rows, "students");
    expect(rows[0]!.name).toBe("Westlands");
  });
});
