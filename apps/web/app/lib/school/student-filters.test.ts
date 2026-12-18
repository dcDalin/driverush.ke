import { describe, expect, it } from "vitest";

import type { StudentRow } from "~/database/schools/dashboard";

import { ALL, filterStudents } from "./student-filters";

const student = (
  email: string,
  status: StudentRow["status"],
  more: Partial<StudentRow> = {},
): StudentRow => ({
  id: email,
  email,
  name: null,
  branchId: "cbd",
  status,
  addedAt: null,
  inviteExpired: false,
  expiresAt: "2026-11-08T00:00:00Z",
  sentCount: 1,
  lastSentAt: "2026-11-01T00:00:00Z",
  summary: null,
  passEndsAt: null,
  lastPractisedAt: null,
  selfJoined: false,
  enrolledBySchool: false,
  branchChoice: null,
  ...more,
});

const students = [
  student("paid@x.test", "active", { name: "Wanjiru Kamau" }),
  student("ended@x.test", "ended", { branchId: "westlands" }),
  student("waiting@x.test", "pending"),
  student("lapsed@x.test", "pending", { inviteExpired: true }),
];

const emails = (q: string, status: string, branch = ALL) =>
  filterStudents(students, { q, branch, status }).map((s) => s.email);

describe("filterStudents", () => {
  it("shows everyone with no filter", () => {
    expect(emails("", ALL)).toHaveLength(4);
  });
  it("paid now: only students whose pass with this school runs", () => {
    expect(emails("", "active")).toEqual(["paid@x.test"]);
  });
  it("pass ended: only enrolled students whose pass has ended", () => {
    expect(emails("", "ended")).toEqual(["ended@x.test"]);
  });
  it("keeps a lapsed invite out of waiting to join, and in invite expired", () => {
    expect(emails("", "pending")).toEqual(["waiting@x.test"]);
    expect(emails("", "expired")).toEqual(["lapsed@x.test"]);
  });
  it("finds a student by name or email, ignoring case and spaces", () => {
    expect(emails("  KAMAU ", ALL)).toEqual(["paid@x.test"]);
    expect(emails("ENDED@", ALL)).toEqual(["ended@x.test"]);
    expect(emails("nobody", ALL)).toEqual([]);
  });
  it("combines the search, the branch and the status", () => {
    expect(emails("ended", "ended", "westlands")).toEqual(["ended@x.test"]);
    expect(emails("ended", "ended", "cbd")).toEqual([]);
    expect(emails("paid", "ended")).toEqual([]);
  });
});
