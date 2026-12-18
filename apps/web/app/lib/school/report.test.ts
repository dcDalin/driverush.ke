import { describe, expect, it } from "vitest";

import type { SchoolReport } from "~/database/schools/reports";

import {
  enrolmentGroups,
  enrolmentTotals,
  helpLine,
  hoursMinutes,
  kenyaMonth,
  monthLabel,
  previousMonth,
  reportCsv,
  reportMonth,
  reportMonths,
  reportSentence,
  revenueGroups,
} from "./report";

// 4 Dec 2026, 22:30 in Nairobi (19:30 UTC).
const NOW = Date.parse("2026-12-04T19:30:00Z");

const report: SchoolReport = {
  month: "2026-11-01",
  school_name: "Heltz Driving Academy",
  this_month: false,
  money_shown: true,
  enrolled: 16,
  joined: 8,
  active: 8,
  minutes: 513,
  ready: 1,
  lessons: 12,
  road_tests: 3,
  passes: 8,
  money: { paid_kes: 5600, fees_kes: 84, earned_kes: 3116 },
  top: [
    {
      link_id: "l1",
      name: "=Baraka, W",
      branch_id: "b1",
      points: 1920,
      readiness: 20,
      minutes: 51,
    },
  ],
  help: [
    {
      link_id: "l2",
      name: "Naliaka",
      branch_id: "b2",
      reason: "stuck",
      stuck_on: "Turn left",
      minutes: 30,
    },
  ],
  branches: [
    {
      branch_id: "b1",
      name: "Donholm",
      enrolled: 7,
      joined: 3,
      active: 3,
      minutes: 200,
      ready: 1,
      lessons: 5,
      passes: 3,
      paid_kes: 2100,
      earned_kes: 1168.5,
    },
  ],
};

describe("report months", () => {
  it("knows the Kenyan month, its name and the one before", () => {
    expect(kenyaMonth(NOW)).toBe("2026-12");
    // 31 Dec 22:00 UTC is already 1 Jan in Nairobi.
    expect(kenyaMonth(Date.parse("2026-12-31T22:00:00Z"))).toBe("2027-01");
    expect(monthLabel("2026-11-01")).toBe("November 2026");
    expect(previousMonth("2027-01")).toBe("2026-12");
    expect(previousMonth("2026-11")).toBe("2026-10");
  });

  it("offers this month and the eleven before, newest first", () => {
    const months = reportMonths(NOW);
    expect(months).toHaveLength(12);
    expect(months[0]).toEqual({ value: "2026-12", label: "December 2026" });
    expect(months.at(-1)?.value).toBe("2026-01");
  });

  it("reads ?month= safely", () => {
    expect(reportMonth(null, NOW)).toBe("2026-12");
    expect(reportMonth("2026-10", NOW)).toBe("2026-10");
    expect(reportMonth("2027-01", NOW)).toBe("2026-12");
    expect(reportMonth("nonsense", NOW)).toBe("2026-12");
  });
});

describe("report words", () => {
  it("says time in hours and minutes", () => {
    expect(hoursMinutes(45)).toBe("45 min");
    expect(hoursMinutes(120)).toBe("2 h");
    expect(hoursMinutes(513)).toBe("8 h 33 min");
  });

  it("says why someone needs help", () => {
    expect(helpLine(report.help[0]!)).toBe("Keeps failing Turn left");
    expect(
      helpLine({ ...report.help[0]!, reason: "inactive", stuck_on: null }),
    ).toBe("Did not practise this month");
    expect(
      helpLine({ ...report.help[0]!, reason: "little", stuck_on: null }),
    ).toBe("Only 30 min of practice this month");
  });
});

describe("the month in a sentence", () => {
  it("says who practised, who joined and who is ready", () => {
    expect(reportSentence(report)).toBe(
      "In November 2026, 8 of your 16 students practised, for 8 h 33 min in all. 8 new students joined. 1 was ready for the test.",
    );
    expect(
      reportSentence({ ...report, this_month: true, joined: 0, ready: 0 }),
    ).toBe(
      "So far in November 2026, 8 of your 16 students practised, for 8 h 33 min in all. No new student joined.",
    );
    expect(reportSentence({ ...report, enrolled: 0 })).toBe(
      "In November 2026, no student had a pass running with you.",
    );
  });
});

describe("the overview's charts", () => {
  it("names each week and adds them up", () => {
    const weeks = [
      { week: "2026-11-23", joined: 2, ended: 1 },
      { week: "2026-11-30", joined: 3, ended: 0 },
    ];
    expect(enrolmentGroups(weeks)[1]).toMatchObject({
      key: "2026-11-30",
      short: "30 Nov",
      long: "Week of 30 Nov",
      values: { joined: 3, ended: 0 },
    });
    expect(enrolmentTotals(weeks)).toEqual({ joined: 5, ended: 1, change: 4 });
  });

  it("names each month and rounds the money", () => {
    const [m] = revenueGroups([
      {
        month: "2026-11-01",
        passes: 8,
        paid_kes: 5600,
        fees_kes: 84,
        earned_kes: 3116.5,
      },
    ]);
    expect(m).toMatchObject({
      short: "Nov",
      long: "November 2026",
      values: { paid: 5600, earned: 3117 },
    });
  });
});

describe("the report as a CSV", () => {
  const names = new Map([
    ["b1", "Donholm"],
    ["b2", "Embakasi"],
  ]);

  it("has the figures, the money, the branches, the top and who needs help", () => {
    const csv = reportCsv(report, names);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    const lines = csv.slice(1).split("\r\n");
    expect(lines[0]).toBe("Report,Heltz Driving Academy,November 2026");
    expect(csv).toContain(
      "Students enrolled,16,had a pass running in the month",
    );
    expect(csv).toContain("You earned (KES),3116,your share less the fees");
    expect(csv).toContain("Donholm,7,3,3,200,1,5,3,2100,1168.5");
    // A name a spreadsheet would run as a formula is written as text.
    expect(csv).toContain(`"'=Baraka, W",Donholm,1920,20,51`);
    expect(csv).toContain("Naliaka,Embakasi,Keeps failing Turn left,30");
  });

  it("leaves the money out of an admin's", () => {
    const csv = reportCsv(
      {
        ...report,
        money: null,
        money_shown: false,
        branches: report.branches.map((b) => ({
          ...b,
          paid_kes: null,
          earned_kes: null,
        })),
      },
      names,
    );
    expect(csv).not.toContain("KES");
    expect(csv).toContain("Donholm,7,3,3,200,1,5,3\r\n");
  });
});
