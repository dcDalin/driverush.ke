import { locate, ringRadius } from "@workspace/board-core/geometry";
import { describe, expect, it } from "vitest";

import { trueFalseScore } from "~/lib/lesson/score";

import {
  lineLength,
  pointAlong,
  rightWays,
  wayLine,
  waysFor,
} from "./lane-routes";

describe("the ways out of a lane", () => {
  it("are the board trainer's own: 2124 and 215", () => {
    expect([1, 2, 3, 4].map((l) => rightWays(4, l).size).join("")).toBe("2124");
    expect([1, 2, 3].map((l) => rightWays(3, l).size).join("")).toBe("215");
    expect([...rightWays(4, 4)].sort()).toEqual([
      "back-180",
      "left-270",
      "right-90",
      "straight-360",
    ]);
    expect(rightWays(3, 3).has("right-90-lane4")).toBe(true);
  });

  it("offers each road its own ways", () => {
    expect(waysFor(4).map((w) => w.key)).not.toContain("right-90-lane4");
    expect(waysFor(3).map((w) => w.key)).not.toContain("straight-360");
  });

  it("is scored all or nothing, as BoardLanes was", () => {
    expect([0, 1, 2].map(trueFalseScore)).toEqual([100, 50, 0]);
  });
});

describe("the line each way drives", () => {
  for (const lanes of [4, 3]) {
    for (let lane = 1; lane <= lanes; lane += 1) {
      for (const key of rightWays(lanes, lane)) {
        it(`keeps left: ${lanes}-lane road, lane ${lane}, ${key}`, () => {
          const line = wayLine(lanes, lane, key);
          expect(line.legal).toBe(true);
          const first = line.points[0]!;
          const last = line.points.at(-1)!;
          // In: in its own lane, on the side driving in.
          expect(locate(first.x, first.z)).toMatchObject({
            kind: "arm",
            side: "approach",
            lane,
          });
          // Out: on the side driving away, in the option's lane.
          expect(locate(last.x, last.z)).toMatchObject({
            kind: "arm",
            side: "exit",
            lane: line.exit,
          });
          // Round: clockwise, the way Kenya goes round.
          let turned = 0;
          for (let i = 1; i < line.points.length; i += 1) {
            const a = line.points[i - 1]!;
            const b = line.points[i]!;
            if (Math.hypot(a.x, a.z) > ringRadius(1) + 1) continue;
            turned += a.x * b.z - a.z * b.x;
          }
          expect(turned).toBeGreaterThan(0);
        });
      }
    }
  }

  it("goes once more round for a 270° and a 360°", () => {
    const right = lineLength(wayLine(4, 4, "right-90").points);
    const q = lineLength(wayLine(4, 4, "left-270").points);
    // 450° round the island against 270°: half a circle of ring lane 4 more.
    expect(q - right).toBeGreaterThan(Math.PI * ringRadius(4) * 0.9);
  });

  it("draws a wrong pick where that lane would really go", () => {
    const wrong = wayLine(4, 1, "right-90");
    expect(wrong.legal).toBe(false);
    expect(wrong.ring).toBe(1);
  });

  it("finds a point and its heading along a line", () => {
    const line = [
      { x: 0, z: 0 },
      { x: 10, z: 0 },
    ];
    expect(pointAlong(line, 0.5)).toMatchObject({ x: 5, z: 0, angle: 0 });
  });
});
