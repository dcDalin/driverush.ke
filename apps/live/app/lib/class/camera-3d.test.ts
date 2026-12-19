import { describe, expect, it } from "vitest";

import { groundAt, keeping, rigFor, TILT } from "./camera-3d";

const cam = { x: 10, z: -20, w: 80, h: 80 };

describe("the 3D camera", () => {
  it("looks at the middle of its box, straight down or leaning back", () => {
    for (const tilt of [0, TILT]) {
      const mid = groundAt(cam, 1.5, tilt, 0.5, 0.5);
      expect(mid.x).toBeCloseTo(10);
      expect(mid.z).toBeCloseTo(-20);
    }
    expect(rigFor(cam, 1, TILT).position[2]).toBeGreaterThan(cam.z);
  });

  it("shows the box's height down the screen when it looks straight down", () => {
    const top = groundAt(cam, 1, 0, 0.5, 0);
    const bottom = groundAt(cam, 1, 0, 0.5, 1);
    expect(bottom.z - top.z).toBeCloseTo(80);
    const left = groundAt(cam, 2, 0, 0, 0.5);
    expect(left.x).toBeCloseTo(10 - 80);
  });

  it("keeps a board point under the finger as it pans and zooms", () => {
    for (const tilt of [0, TILT]) {
      const at = { x: 30, z: 5 };
      for (const scale of [1, 0.5, 2]) {
        const next = keeping(cam, at, 0.3, 0.7, 1.4, tilt, scale);
        const under = groundAt(next, 1.4, tilt, 0.3, 0.7);
        expect(under.x).toBeCloseTo(30);
        expect(under.z).toBeCloseTo(5);
      }
    }
  });

  it("puts the north of the board at the top of the screen", () => {
    const top = groundAt(cam, 1, TILT, 0.5, 0.2);
    const bottom = groundAt(cam, 1, TILT, 0.5, 0.8);
    expect(top.z).toBeLessThan(bottom.z);
  });
});
