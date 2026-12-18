import { describe, expect, it } from "vitest";

import { checkIsLate, issueLine } from "./paystack-check";

describe("issueLine", () => {
  it("names the school and its share for a school's sale not paid out (the bug)", () => {
    const line = issueLine({
      kind: "not_paid_out",
      reference: "dr_abc",
      payee: "Gonasi",
      school: "Gonasi",
      amount_kes: 63.5,
      paid_on: "2026-12-12",
    });
    expect(line.badge).toBe("Payout");
    expect(line.text).toContain("Gonasi");
    expect(line.text).toContain("dr_abc");
    expect(line.text).toContain("63.50");
  });

  it("says a payment Paystack has nowhere, not 'missing'", () => {
    expect(
      issueLine({
        kind: "settled_not_paid",
        reference: "dr_x",
        theirs: "missing",
      }).text,
    ).toContain("nowhere");
    expect(
      issueLine({
        kind: "settled_not_paid",
        reference: "dr_x",
        theirs: "abandoned",
      }).text,
    ).toContain("abandoned");
  });

  it("gives every kind the database makes its own line", () => {
    const kinds = [
      "paystack_only",
      "not_ours",
      "paid_not_settled",
      "settled_not_paid",
      "refunded_at_paystack",
      "amount_differs",
      "fee_differs",
      "not_paid_out",
      "payout_differs",
      "payout_without_sales",
      "job_problem",
      "paystack_unreachable",
      "and_more",
    ];
    for (const kind of kinds) {
      expect(issueLine({ kind }).badge, kind).not.toBe("Check");
    }
  });

  it("still says something for a kind it does not know", () => {
    expect(issueLine({ kind: "new_kind", reference: "dr_y" })).toMatchObject({
      badge: "Check",
      text: "new_kind (dr_y)",
    });
  });

  it("never prints undefined for missing fields", () => {
    for (const kind of [
      "payout_differs",
      "not_paid_out",
      "fee_differs",
      "amount_differs",
    ]) {
      expect(issueLine({ kind }).text).not.toContain("undefined");
    }
  });
});

describe("checkIsLate", () => {
  const now = Date.parse("2026-12-15T09:00:00Z");
  it("this hour's or the last's is on time", () => {
    expect(checkIsLate("2026-12-15T08:10:00Z", now)).toBe(false);
    expect(checkIsLate("2026-12-15T06:10:00Z", now)).toBe(false);
  });
  it("one over three hours old is late (two hourly runs missed)", () => {
    expect(checkIsLate("2026-12-15T05:50:00Z", now)).toBe(true);
  });
});
