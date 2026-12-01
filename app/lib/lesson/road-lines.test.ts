import { describe, expect, it } from "vitest";

import { isRoadLine, mayOvertake, ROAD_LINES } from "./road-lines";

describe("road lines", () => {
  it("lets you cross a broken line only when the road is clear", () => {
    expect(mayOvertake("yellow-broken", true)).toBeNull();
    expect(mayOvertake("yellow-broken", false)).toBe("traffic");
    expect(mayOvertake("white-broken", true)).toBeNull();
  });

  it("never lets you cross a continuous line, however clear the road", () => {
    expect(mayOvertake("yellow-continuous", true)).toBe("line");
    expect(mayOvertake("white-continuous", true)).toBe("line");
    expect(mayOvertake("yellow-continuous", false)).toBe("line");
  });

  it("puts white between lanes and yellow down the middle", () => {
    for (const line of Object.values(ROAD_LINES)) {
      expect(line.where).toBe(
        line.colour === "white"
          ? "Between lanes going the same way"
          : "Down the middle of a two-way road",
      );
    }
  });

  it("knows a line by its name", () => {
    expect(isRoadLine("yellow-broken")).toBe(true);
    expect(isRoadLine("double-yellow")).toBe(false);
  });
});
