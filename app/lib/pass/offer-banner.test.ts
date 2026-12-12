import { describe, expect, it } from "vitest";

import {
  isChristmasOffer,
  lastDaySaid,
  nudgeLines,
  payLabel,
} from "./offer-banner";

// The launch offer: its last day 31 Dec, ending at midnight in Nairobi.
const launch = {
  price_kes: 10,
  list_price_kes: 1200,
  offer_ends_at: "2026-12-31T21:00:00Z",
};

describe("the offer banner's words", () => {
  it("names the last day in Nairobi, not the midnight after it", () => {
    expect(lastDaySaid(launch.offer_ends_at)).toBe("31 Dec");
  });

  it("takes turns with three lines, the chapati only at pocket change", () => {
    expect(nudgeLines(launch)).toEqual([
      "Unwrap every level, all theory, 145 signs.",
      "Less than a chapati. Seriously.",
      "Back to KES 1,200 after 31 Dec.",
    ]);
    const dearer = nudgeLines({
      ...launch,
      price_kes: 600,
      offer_ends_at: null,
    });
    expect(dearer).toHaveLength(3);
    expect(dearer).not.toContain("Less than a chapati. Seriously.");
    expect(dearer.at(-1)).toBe("Usually KES 1,200.");
    expect(dearer[0]).toBe("Every board level, all theory, 145 road signs.");
  });

  it("dresses up for Christmas only when the last day is over the holidays", () => {
    expect(isChristmasOffer(launch.offer_ends_at)).toBe(true);
    // Ends at midnight after 6 Jan: still the holidays.
    expect(isChristmasOffer("2027-01-06T21:00:00Z")).toBe(true);
    expect(isChristmasOffer("2027-01-07T21:00:00Z")).toBe(false);
    // Midnight after 30 Nov is still November's offer.
    expect(isChristmasOffer("2026-11-30T21:00:00Z")).toBe(false);
    expect(isChristmasOffer("2027-03-31T21:00:00Z")).toBe(false);
    expect(isChristmasOffer(null)).toBe(false);
  });

  it("says bob only while the price is pocket change", () => {
    expect(payLabel(10)).toBe("Pay 10 bob");
    expect(payLabel(600)).toBe("Get it");
  });
});
