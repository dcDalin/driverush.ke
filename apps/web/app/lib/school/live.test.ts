/**
 * A school's live classes in the dashboard's words (`live.ts`): the state
 * from `school_live_status`, a reason for every block the database names
 * (`private.live_blocked`) and every pause, and the money at the school's
 * price, rounded down part by part as the checkout fixes it.
 */
import { describe, expect, it } from "vitest";

import {
  blockSaid,
  learnerHoursSaid,
  liveLockedUntil,
  liveMoney,
  liveStateOf,
  lockAheadSaid,
  lockSaid,
  pausedSaid,
} from "./live";

describe("liveStateOf", () => {
  const base = { live_on: false, pending_acceptance: false, paused: null };

  it("is on while classes run", () => {
    expect(liveStateOf({ ...base, live_on: true })).toBe("on");
  });

  it("waits for the owner's yes before anything else", () => {
    expect(
      liveStateOf({
        ...base,
        pending_acceptance: true,
        paused: "deal_not_accepted",
      }),
    ).toBe("waiting");
  });

  it("is paused when in the deal but not running", () => {
    expect(liveStateOf({ ...base, paused: "payments_not_ready" })).toBe(
      "paused",
    );
  });

  it("is off otherwise", () => {
    expect(liveStateOf(base)).toBe("off");
  });
});

describe("blockSaid", () => {
  const BLOCKS = [
    "school_in_setup",
    "school_inactive",
    "payments_not_ready",
    "deal_not_accepted",
    "live_over_ceiling",
  ];

  it.each(BLOCKS)("has its own words for %s", (block) => {
    const said = blockSaid(block, true);
    expect(said.title).not.toBe(blockSaid("something_new", true).title);
    expect(said.body).not.toMatch(/—/);
  });

  it("sends the owner to fix it, and tells an admin who can", () => {
    expect(blockSaid("payments_not_ready", true).action?.page).toBe("passes");
    expect(blockSaid("deal_not_accepted", true).action?.page).toBe("agreement");
    expect(blockSaid("payments_not_ready", false).action).toBeUndefined();
    expect(blockSaid("deal_not_accepted", false).body).toMatch(/owner/);
  });

  it("says something for a reason it does not know", () => {
    expect(blockSaid("something_new", true).title).toBeTruthy();
  });
});

describe("pausedSaid", () => {
  it("says why for each pause", () => {
    expect(pausedSaid("payments_not_ready", true).title).toMatch(/bank/);
    expect(pausedSaid("deal_not_accepted", true).action?.page).toBe(
      "agreement",
    );
    expect(pausedSaid("school_inactive", true).title).toMatch(/school/);
  });
});

describe("liveMoney", () => {
  it("rounds the deal's cut and the live part down, each on its own", () => {
    // KES 999 at 40% + 10%: 399.6 -> 399, 99.9 -> 99 (not 499.5 -> 499).
    expect(
      liveMoney({
        price_kes: 999,
        deal_percent: 40,
        live_percent: 10,
        default_live_percent: 10,
      }),
    ).toEqual({
      priceKes: 999,
      dealPercent: 40,
      livePercent: 10,
      dealCutKes: 399,
      liveCutKes: 99,
      schoolKesWith: 501,
      schoolKesWithout: 600,
    });
  });

  it("uses the default percentage while live classes are off", () => {
    const money = liveMoney({
      price_kes: 700,
      deal_percent: 40,
      live_percent: null,
      default_live_percent: 10,
    });
    expect(money?.liveCutKes).toBe(70);
    expect(money?.schoolKesWith).toBe(350);
    expect(money?.schoolKesWithout).toBe(420);
  });

  it("is nothing without the money (an admin) or a price", () => {
    const admin = {
      price_kes: null,
      deal_percent: null,
      live_percent: null,
      default_live_percent: null,
    };
    expect(liveMoney(admin)).toBeNull();
    expect(
      liveMoney({ ...admin, deal_percent: 40, default_live_percent: 10 }),
    ).toBeNull();
  });
});

describe("learnerHoursSaid", () => {
  it("counts whole learner-hours", () => {
    expect(learnerHoursSaid(322.4)).toBe("322 learner-hours");
    expect(learnerHoursSaid(1)).toBe("1 learner-hour");
    expect(learnerHoursSaid(-3)).toBe("0 learner-hours");
    expect(learnerHoursSaid(6600)).toBe("6,600 learner-hours");
  });
});

describe("the 7-day lock", () => {
  // Noon in Nairobi, 19 December 2026.
  const now = new Date("2026-12-19T09:00:00Z");
  const on = {
    live_on: true,
    pending_acceptance: false,
    paused: null,
    locked_until: "2026-12-24T09:00:00Z",
  };

  it("holds while the days run", () => {
    expect(liveLockedUntil(on, now)).toBe("2026-12-24T09:00:00Z");
  });

  it("holds a paused school too", () => {
    expect(
      liveLockedUntil(
        { ...on, live_on: false, paused: "payments_not_ready" },
        now,
      ),
    ).toBe("2026-12-24T09:00:00Z");
  });

  it("lets go once the days are over", () => {
    expect(
      liveLockedUntil({ ...on, locked_until: "2026-12-19T08:59:59Z" }, now),
    ).toBeNull();
    expect(liveLockedUntil({ ...on, locked_until: null }, now)).toBeNull();
  });

  it("never holds a switch-on waiting for the owner's yes", () => {
    expect(
      liveLockedUntil({ ...on, live_on: false, pending_acceptance: true }, now),
    ).toBeNull();
  });

  it("says the day in Nairobi", () => {
    // 22:30 UTC on the 25th is already the 26th in Nairobi.
    expect(lockSaid("2026-12-25T22:30:00Z")).toBe(
      "Live classes stay on until 26 December 2026. You can switch them off from then.",
    );
  });

  it("tells the owner before they switch on", () => {
    expect(lockAheadSaid(now)).toBe(
      "Once on, they stay on for 7 days: you can switch them off from 26 December 2026.",
    );
    // Late at night in Nairobi the days count from Nairobi's date.
    expect(lockAheadSaid(new Date("2026-12-19T22:00:00Z"))).toBe(
      "Once on, they stay on for 7 days: you can switch them off from 27 December 2026.",
    );
  });
});
