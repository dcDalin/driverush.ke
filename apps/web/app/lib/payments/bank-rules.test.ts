import { describe, expect, it } from "vitest";

import { BANK_RULES, bankHold, sendsLeftSaid } from "./bank-rules";

describe("the bank rules in words", () => {
  it("says nothing when a bank may be sent", () => {
    expect(bankHold({ blocked: null, next_send_at: null })).toBeNull();
    expect(bankHold(null)).toBeNull();
  });

  it("says from when a live bank may change, to the owner and to staff", () => {
    const rules = {
      blocked: "bank_too_soon",
      next_send_at: "2027-01-18T09:00:00Z",
    };
    expect(bankHold(rules)?.title).toBe(
      "You can change your bank from 18 January 2027",
    );
    expect(bankHold(rules)?.body).toContain("call DriveRush");
    expect(bankHold(rules, "staff")?.title).toBe(
      "Its bank can change from 18 January 2027",
    );
  });

  it("says the monthly limit", () => {
    const hold = bankHold({
      blocked: "bank_limit",
      next_send_at: "2027-01-02T21:30:00Z",
    });
    // Nairobi is three hours ahead: the 3rd there.
    expect(hold?.title).toBe("You can send another bank from 3 January 2027");
    expect(hold?.body).toContain("3 banks sent in 30 days");
  });

  it("counts the sends left", () => {
    expect(sendsLeftSaid({ sends_left: 2, max_sends: 3 })).toBe(
      "2 of 3 bank sends left in 30 days",
    );
  });

  it("holds the numbers the database does", () => {
    expect(BANK_RULES).toEqual({
      keepDays: 30,
      maxSends: 3,
      windowDays: 30,
      allowDays: 7,
    });
  });

  it("writes no em dashes", () => {
    for (const blocked of ["bank_too_soon", "bank_limit"]) {
      for (const who of ["owner", "staff"] as const) {
        const hold = bankHold(
          { blocked, next_send_at: "2027-01-02T09:00:00Z" },
          who,
        );
        expect(`${hold?.title} ${hold?.body}`).not.toContain("—");
      }
    }
  });
});
