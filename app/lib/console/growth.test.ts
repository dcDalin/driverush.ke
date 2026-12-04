import { describe, expect, it } from "vitest";

import { BUYER_CHANNELS, OFFER_SURFACES } from "~/database/console/growth";

import {
  CHANNEL_LABELS,
  funnelSteps,
  percent,
  sayPercent,
  SURFACE_LABELS,
} from "./growth";

describe("growth in words", () => {
  it("works out a share, and says nothing for nothing", () => {
    expect(percent(1, 3)).toBe(33);
    expect(percent(2, 3)).toBe(67);
    expect(percent(5, 0)).toBeNull();
    expect(sayPercent(71, 197)).toBe("36%");
    expect(sayPercent(0, 0)).toBe("–");
  });

  it("walks the funnel, each step against the one before", () => {
    const steps = funnelSteps({
      signups: 200,
      started: 90,
      offered: 80,
      checkout: 40,
      paid: 30,
      median_days_to_pay: 3,
    });
    expect(steps.map((s) => s.key)).toEqual([
      "signups",
      "started",
      "offered",
      "checkout",
      "paid",
    ]);
    expect(steps.map((s) => s.ofPrevious)).toEqual([null, 45, 89, 50, 75]);
    expect(steps[4]).toMatchObject({ label: "Paid", count: 30 });
  });

  it("names every surface and channel the database counts", () => {
    for (const s of OFFER_SURFACES)
      expect(SURFACE_LABELS[s].label).toBeTruthy();
    for (const c of BUYER_CHANNELS)
      expect(CHANNEL_LABELS[c].label).toBeTruthy();
  });
});
