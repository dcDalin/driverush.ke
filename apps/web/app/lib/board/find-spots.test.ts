import { BOARD_FEATURES, featurePin } from "@workspace/board-core/features";
import { describe, expect, it } from "vitest";

import { ALL_LEVELS } from "./curriculum";
import { FIND_APART, findSpots } from "./curriculum-content";

describe("find it on the board", () => {
  it("asks after the first unit's decks left, with pins a thumb can tell apart", () => {
    const asked = ALL_LEVELS.filter((level) => findSpots(level).length > 0);
    // The roads, the roundabout and the lines are a lesson now (owner,
    // 2026-12-04), which asks with `<BoardFind>`.
    expect(asked.map((level) => level.id)).toEqual([
      "kerbs",
      "stops",
      "parking-zone",
    ]);
    for (const level of asked) {
      const spots = findSpots(level);
      for (const a of spots) {
        for (const b of spots) {
          if (a === b) continue;
          expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThanOrEqual(
            FIND_APART,
          );
        }
      }
    }
  });

  it("puts the roundabout's pin on its lanes, not on the island", () => {
    const pin = (id: string) =>
      featurePin(BOARD_FEATURES.find((f) => f.id === id)!);
    const ring = pin("roundabout");
    const island = pin("island");
    expect(Math.hypot(island.x, island.z)).toBeLessThan(1);
    expect(Math.hypot(ring.x, ring.z)).toBeGreaterThan(13);
  });
});
