import { describe, expect, it } from "vitest";

import { LESSON_AD_PLACES, placesForBuildings } from "./scene-ad";

describe("placesForBuildings", () => {
  it("a street with a duka or a block has both places", () => {
    expect(placesForBuildings(["house", "duka"], true)).toBe(LESSON_AD_PLACES);
    expect(placesForBuildings(["block"], true)).toEqual([
      "billboard",
      "shop_board",
    ]);
  });

  it("a street of houses has only its hoarding: the ad is never lost to a board it lacks", () => {
    expect(placesForBuildings(["house", "house"], true)).toEqual(["billboard"]);
    expect(placesForBuildings([], true)).toEqual(["billboard"]);
  });

  it("a road with no hoarding has only its dukas' boards, or nothing", () => {
    expect(placesForBuildings(["duka", "house"], false)).toEqual([
      "shop_board",
    ]);
    expect(placesForBuildings(["house"], false)).toEqual([]);
  });
});
