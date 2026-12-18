import { describe, expect, it } from "vitest";

import {
  branchChoices,
  branchFilterOptions,
  defaultBranchId,
} from "./branches";

const cbd = { id: "cbd", name: "Nairobi CBD", is_active: true };
const westlands = { id: "west", name: "Westlands", is_active: true };
const karen = { id: "karen", name: "Karen", is_active: true };
const closed = { id: "closed", name: "Athi River", is_active: false };
const branches = [cbd, westlands, karen, closed];

describe("defaultBranchId", () => {
  it("starts an admin on their assigned branch", () => {
    expect(defaultBranchId(branches, ["west"])).toBe("west");
  });

  it("takes the first by name when they have several", () => {
    expect(defaultBranchId(branches, ["west", "cbd"])).toBe("cbd");
  });

  it("skips an assigned branch that is closed", () => {
    expect(defaultBranchId(branches, ["closed", "west"])).toBe("west");
    expect(defaultBranchId(branches, ["closed"])).toBe("karen");
  });

  it("starts the owner (no assignment) on the first open branch by name", () => {
    expect(defaultBranchId(branches, [])).toBe("karen");
  });

  it("is null when no branch is open", () => {
    expect(defaultBranchId([closed], ["closed"])).toBeNull();
  });
});

describe("branchChoices", () => {
  it("lists every open branch, the default first", () => {
    expect(branchChoices(branches, "west").map((b) => b.id)).toEqual([
      "west",
      "karen",
      "cbd",
    ]);
  });

  it("leaves out the branch a student is already in", () => {
    expect(branchChoices(branches, "west", "west").map((b) => b.id)).toEqual([
      "karen",
      "cbd",
    ]);
  });
});

describe("branchFilterOptions", () => {
  it("offers every branch, the viewer's own first and marked", () => {
    expect(branchFilterOptions(branches, ["west"], "all")).toEqual([
      { value: "all", label: "All branches" },
      { value: "west", label: "Westlands (your branch)" },
      { value: "closed", label: "Athi River" },
      { value: "karen", label: "Karen" },
      { value: "cbd", label: "Nairobi CBD" },
    ]);
  });

  it("marks nothing for the owner", () => {
    expect(
      branchFilterOptions(branches, [], "all").some((o) =>
        o.label.includes("your branch"),
      ),
    ).toBe(false);
  });
});
