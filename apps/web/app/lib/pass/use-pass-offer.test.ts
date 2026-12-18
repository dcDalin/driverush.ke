import { describe, expect, it } from "vitest";

import type { OwnPassPrice } from "~/database/billing/checkout";

import { countdownSaid, liveMonthOffer } from "./use-pass-offer";

const NOW = Date.parse("2026-12-06T09:00:00Z");
const month: OwnPassPrice = {
  code: "learner_pass",
  name: "DriveRush pass",
  months: 1,
  list_price_kes: 1200,
  price_kes: 10,
  offer_id: "o1",
  offer_label: "Launch month",
  offer_starts_at: "2026-12-06T00:00:00Z",
  offer_ends_at: "2026-12-31T21:00:00Z",
};

describe("the month's offer", () => {
  it("is the month pass under its list price", () => {
    expect(liveMonthOffer([month], NOW)).toBe(month);
  });
  it("is none at the list price, past its end, or with no month pass", () => {
    expect(
      liveMonthOffer([{ ...month, price_kes: 1200, offer_id: null }], NOW),
    ).toBeNull();
    expect(
      liveMonthOffer([month], Date.parse("2027-01-01T00:00:00Z")),
    ).toBeNull();
    expect(liveMonthOffer([{ ...month, months: 3 }], NOW)).toBeNull();
  });
  it("counts down in days and hours, then hours and minutes", () => {
    expect(countdownSaid("2026-12-09T13:30:00Z", NOW)).toBe("3d 4h");
    expect(countdownSaid("2026-12-06T13:12:00Z", NOW)).toBe("4h 12m");
    expect(countdownSaid("2026-12-06T09:00:10Z", NOW)).toBe("1m");
  });
});
