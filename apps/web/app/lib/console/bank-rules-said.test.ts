import { describe, expect, it } from "vitest";

import { bankRulesSaid } from "./bank-rules-said";

const base = {
  bank_live_since: "2026-12-18T09:00:00Z",
  sends_in_window: 1,
  max_sends: 3,
  allowed_until: null,
  blocked: null,
  next_send_at: null,
};

describe("bankRulesSaid", () => {
  it("says the sends and since when the bank is live", () => {
    expect(bankRulesSaid(base)).toEqual({
      allowed: null,
      hold: null,
      sends: "1 of 3",
      liveSince: "18 December 2026",
    });
  });

  it("says why a new bank is refused, for staff", () => {
    const said = bankRulesSaid({
      ...base,
      blocked: "bank_too_soon",
      next_send_at: "2027-01-17T09:00:00Z",
    });
    expect(said.hold?.title).toBe("Its bank can change from 17 January 2027");
    expect(said.allowed).toBeNull();
  });

  it("an early change allowed stands in for the hold", () => {
    const said = bankRulesSaid({
      ...base,
      blocked: "bank_too_soon",
      next_send_at: "2027-01-17T09:00:00Z",
      allowed_until: "2026-12-26T09:00:00Z",
    });
    expect(said.allowed).toBe("Allowed until 26 December 2026");
    expect(said.hold).toBeNull();
  });

  it("reads no sends and no live bank plainly", () => {
    const said = bankRulesSaid({
      ...base,
      bank_live_since: null,
      sends_in_window: null,
      max_sends: null,
    });
    expect(said.sends).toBe("0 of 3");
    expect(said.liveSince).toBeNull();
  });
});
