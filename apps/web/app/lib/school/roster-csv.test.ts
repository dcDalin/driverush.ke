import { describe, expect, it } from "vitest";

import type { RosterRow } from "~/database/schools/progress";

import { csvCell, rosterCsv } from "./roster-csv";

const row: RosterRow = {
  link_id: "l1",
  branch_id: "b1",
  email: "amina@learner.test",
  full_name: "Amina, Wanjiru",
  joined_at: "2026-11-01T08:00:00Z",
  pass_ends_at: "2026-12-31T08:00:00Z",
  pass_running: true,
  levels_done: 20,
  levels_total: 59,
  readiness: 31,
  next_level_title: null,
  stuck_level_title: null,
  signs_mastered: 4,
  streak_days: 2,
  practice_days: 9,
  last_active_at: "2026-11-29T15:00:00Z",
  total_seconds: 5400,
  mock_best_clean: null,
  mock_best_total: null,
  ready: false,
  test_date: null,
  test_result: null,
  source: "invite",
  added_by_name: "Jane Admin",
  school_enrolled_at: null,
  branch_choice: null,
};

describe("csvCell", () => {
  it("writes a would-be formula as text", () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell("+254700")).toBe("'+254700");
    expect(csvCell("-1")).toBe("'-1");
    expect(csvCell("@sum")).toBe("'@sum");
  });
  it("quotes commas, quotes and new lines", () => {
    expect(csvCell("a,b")).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell("two\nlines")).toBe('"two\nlines"');
  });
  it("leaves plain values and blanks", () => {
    expect(csvCell(42)).toBe("42");
    expect(csvCell(null)).toBe("");
    expect(csvCell(true)).toBe("yes");
  });
});

describe("rosterCsv", () => {
  it("writes a header and one row a student", () => {
    const csv = rosterCsv([row], new Map([["b1", "CBD"]]));
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    const lines = csv.slice(1).trim().split("\r\n");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatch(/^Name,Email,Branch,/);
    expect(lines[1]).toBe(
      '"Amina, Wanjiru",amina@learner.test,CBD,2026-11-01,invited,Jane Admin,2026-12-31,running,31,no,20,59,90,9,2,2026-11-29,,,4,,',
    );
  });

  it("says who came on their own, and an adder's name is never a formula", () => {
    const csv = rosterCsv(
      [
        { ...row, source: "school_code", added_by_name: null },
        { ...row, source: "bulk", added_by_name: "=cmd()" },
        {
          ...row,
          source: "school_code",
          added_by_name: null,
          school_enrolled_at: "2026-12-05T08:00:00Z",
        },
        {
          ...row,
          source: "school_code",
          added_by_name: null,
          branch_choice: "assigned",
        },
        {
          ...row,
          source: "school_code",
          added_by_name: null,
          branch_choice: "picked",
        },
      ],
      new Map([["b1", "CBD"]]),
    );
    const [, own, bulk, enrolled, assigned, picked] = csv
      .slice(1)
      .trim()
      .split("\r\n");
    expect(own).toContain(",on their own,,");
    expect(enrolled).toContain(',"on their own, then enrolled",,');
    // They left the branch on /pass: the school is told (owner, 2026-12-05).
    expect(assigned).toContain(',"on their own, branch not picked",,');
    expect(picked).toContain(",on their own,,");
    expect(bulk).toContain(",invited with a class,'=cmd(),");
  });
});
