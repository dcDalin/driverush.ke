import { describe, expect, it } from "vitest";

import { bayAt, onBayRows, parkedSpots, parkingBays } from "./full-board";

describe("parking bays", () => {
  it("seven angle bays a row and two flush boxes", () => {
    const bays = parkingBays();
    expect(bays.filter((b) => b.kind === "angle")).toHaveLength(14);
    expect(bays.filter((b) => b.kind === "flush")).toHaveLength(2);
  });

  it("each bay's car stands in its own outline, on the bay rows if angled", () => {
    for (const bay of parkingBays()) {
      expect(bayAt(bay.pose.x, bay.pose.z)).toBe(bay);
      expect(onBayRows(bay.pose.x, bay.pose.z)).toBe(bay.kind === "angle");
    }
  });

  it("the parked cars the board is dressed with stand in its bays", () => {
    const all = [1, 2, 3, 4, 5, 6, 7];
    const spots = parkedSpots({ right: all, left: all, flush: [1, 2] });
    for (const spot of spots) {
      const bay = bayAt(spot.x, spot.z)!;
      expect(bay.pose.x).toBeCloseTo(spot.x);
      expect(bay.pose.z).toBeCloseTo(spot.z);
      expect(bay.pose.heading).toBeCloseTo(spot.heading);
    }
  });
});
