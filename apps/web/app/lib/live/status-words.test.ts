import { describe, expect, it } from "vitest";

import {
  liveBlockSaid,
  livePauseSaid,
  liveStanding,
  liveSwitchBlock,
} from "./status-words";

const EM_DASH = String.fromCharCode(0x2014);

describe("where live classes stand", () => {
  it("is on while they run", () => {
    expect(
      liveStanding({
        live_on: true,
        live_percent: 10,
        pending_acceptance: false,
      }),
    ).toBe("on");
  });

  it("is off with no live percentage on the deal in force", () => {
    expect(
      liveStanding({
        live_on: false,
        live_percent: null,
        pending_acceptance: false,
      }),
    ).toBe("off");
  });

  it("waits for the owner on a live deal not accepted", () => {
    expect(
      liveStanding({
        live_on: false,
        live_percent: 12,
        pending_acceptance: true,
      }),
    ).toBe("waiting");
  });

  it("is paused when accepted but not running", () => {
    expect(
      liveStanding({
        live_on: false,
        live_percent: 10,
        pending_acceptance: false,
      }),
    ).toBe("paused");
  });
});

describe("why it cannot be switched on", () => {
  it("says nothing when nothing blocks it", () => {
    expect(liveBlockSaid(null, "staff")).toBeNull();
    expect(liveBlockSaid("", "owner")).toBeNull();
  });

  it("tells staff and the owner different things", () => {
    expect(liveBlockSaid("payments_not_ready", "staff")).toMatch(
      /approve its bank/,
    );
    expect(liveBlockSaid("payments_not_ready", "owner")).toMatch(/Passes page/);
    expect(liveBlockSaid("school_in_setup", "staff")).toMatch(/Hand it over/);
  });

  it("gives the ceiling's numbers when it has them", () => {
    expect(
      liveBlockSaid("live_over_ceiling", "staff", {
        dealPercent: 50,
        livePercent: 15,
        totalPercentMax: 60,
      }),
    ).toBe(
      "The deal (50%) and live classes (15%) come to 65%, over the 60% ceiling. Lower one of them first.",
    );
    expect(liveBlockSaid("live_over_ceiling", "staff")).toMatch(/ceiling/);
  });

  it("still reads as a sentence for a code it does not know", () => {
    expect(liveBlockSaid("something_new", "staff")).toBe(
      "Live classes cannot be switched on right now.",
    );
  });

  it("never uses an em dash", () => {
    const codes = [
      "school_in_setup",
      "school_inactive",
      "payments_not_ready",
      "deal_not_accepted",
      "live_over_ceiling",
    ];
    for (const who of ["staff", "owner"] as const) {
      for (const code of codes) {
        expect(liveBlockSaid(code, who)).not.toContain(EM_DASH);
        expect(livePauseSaid(code, who)).not.toContain(EM_DASH);
      }
    }
  });
});

describe("why it is paused", () => {
  it("names the bank, the owner's yes or the school", () => {
    expect(livePauseSaid("payments_not_ready", "staff")).toMatch(/Paystack/);
    expect(livePauseSaid("deal_not_accepted", "staff")).toMatch(/owner/);
    expect(livePauseSaid("school_inactive", "owner")).toBe(
      "Your school is not active.",
    );
    expect(livePauseSaid(null, "staff")).toBeNull();
  });
});

describe("why Switch on is off", () => {
  it("names the ceiling at the live percentage, or the default when off", () => {
    expect(
      liveSwitchBlock({
        blocked: "live_over_ceiling",
        deal_percent: 55,
        live_percent: null,
        default_live_percent: 10,
        total_percent_max: 60,
      }),
    ).toMatch(/55%.*10%.*65%.*60%/);
    expect(
      liveSwitchBlock({
        blocked: null,
        deal_percent: 40,
        live_percent: null,
        default_live_percent: 10,
        total_percent_max: 60,
      }),
    ).toBeNull();
  });
});
