import { describe, expect, it } from "vitest";

import {
  currentDeal,
  cutOf,
  dealLines,
  dealState,
  dealSubject,
  exampleLine,
  keepsSaid,
  kenyaToday,
  kesSaid,
  upcomingDeal,
} from "./deal";

const deal = (
  id: string,
  starts_on: string,
  ends_on: string,
  created_at = `${starts_on}T08:00:00Z`,
) => ({ id, starts_on, ends_on, created_at });

describe("a school's deal in force (mirrors private.current_deal)", () => {
  const first = deal("first", "2026-06-01", "2026-12-01");
  const second = deal("second", "2026-12-03", "2027-06-03");
  const later = deal("later", "2027-01-10", "2027-07-10");
  const deals = [later, second, first];

  it("is the latest that has started, by Kenyan date", () => {
    expect(currentDeal(deals, "2026-12-03")?.id).toBe("second");
    expect(currentDeal(deals, "2026-12-02")?.id).toBe("first");
    expect(currentDeal(deals, "2027-01-10")?.id).toBe("later");
    expect(currentDeal(deals, "2026-01-01")).toBeNull();
  });

  it("takes the one set last when two start the same day", () => {
    const again = deal(
      "again",
      "2026-12-03",
      "2027-06-03",
      "2026-12-03T09:00:00Z",
    );
    expect(currentDeal([second, again], "2026-12-03")?.id).toBe("again");
  });

  it("knows a deal set to start later", () => {
    expect(upcomingDeal(deals, "2026-12-03")?.id).toBe("later");
    expect(upcomingDeal(deals, "2027-02-01")).toBeNull();
  });

  it("says where each stands", () => {
    expect(dealState(second, deals, "2026-12-03")).toBe("in-force");
    expect(dealState(first, deals, "2026-12-03")).toBe("replaced");
    expect(dealState(later, deals, "2026-12-03")).toBe("upcoming");
    // Past its end with nothing newer: it still holds.
    expect(dealState(later, deals, "2027-08-01")).toBe("ended");
  });

  it("gives Kenya's date, not the server's", () => {
    // 22:30 UTC on 2 December is 01:30 on 3 December in Nairobi.
    expect(kenyaToday(new Date("2026-12-02T22:30:00Z"))).toBe("2026-12-03");
  });
});

describe("DriveRush's cut of a school pass", () => {
  it("is the deal's percentage of the price, rounded down to the shilling", () => {
    expect(cutOf(700, 25)).toBe(175);
    expect(cutOf(1000, 10)).toBe(100);
    expect(cutOf(699, 50)).toBe(349);
    expect(cutOf(101, 25)).toBe(25);
  });
});

describe("the deal's words (email, page and PDF)", () => {
  const facts = {
    school: "Heltz",
    percent: 25,
    minPriceKes: 100,
    startsOn: "2026-12-03",
    endsOn: "2027-06-03",
  };

  it("say what DriveRush keeps, the floor, the fee and the term", () => {
    const text = dealLines(facts).join(" ");
    expect(text).toContain(
      "DriveRush keeps 25% of the price of each pass a student buys through Heltz.",
    );
    expect(text).toContain("at least KES 100");
    expect(text).toContain("the other 75% of every pass is yours");
    expect(text).toContain("Paystack's fee comes out of your share");
    expect(text).toContain("from 3 December 2026 to 3 June 2027");
    expect(text).toContain("may change it with notice");
  });

  it("add DriveRush's note, and an example at the school's price", () => {
    expect(dealLines({ ...facts, note: "Launch rate." }).at(-1)).toBe(
      "DriveRush's note: Launch rate.",
    );
    expect(exampleLine(25, 1200)).toBe(
      "For example, at your price of KES 1,200, DriveRush keeps KES 300 and you get KES 900, less Paystack's fee.",
    );
    expect(exampleLine(25, null)).toBeNull();
  });

  it("add live classes when the school has them (owner, 2026-12-18)", () => {
    const live = { ...facts, percent: 30, livePercent: 10 };
    const text = dealLines(live).join(" ");
    expect(text).toContain(
      "DriveRush keeps 40% of the price of each pass a student buys through Heltz: 30% for the pass and 10% for live classes.",
    );
    expect(text).toContain("the other 60% of every pass is yours");
    expect(text).toContain("Live classes are on.");
    expect(text).toContain("stay on for at least 7 days");
    expect(dealLines(facts).join(" ")).not.toContain("live classes");
    expect(exampleLine(30, 700, 10)).toBe(
      "For example, at your price of KES 700, DriveRush keeps KES 280 (KES 70 of it for live classes) and you get KES 420, less Paystack's fee.",
    );
    // Each part is rounded down on its own, as the checkout does.
    expect(exampleLine(25, 699, 10)).toContain("DriveRush keeps KES 243");
    expect(keepsSaid(30, 10)).toBe(
      "40% of each pass (10% of it for live classes)",
    );
    expect(keepsSaid(30, null)).toBe("30% of each pass");
    expect(dealSubject(live, false)).toContain("40% of each pass");
  });

  it("write shillings with commas, and no em dashes", () => {
    expect(kesSaid(1200)).toBe("KES 1,200");
    expect(dealLines({ ...facts, note: "x" }).join(" ")).not.toContain("—");
  });
});
