import type { Piece } from "@workspace/live-protocol/board";
import { describe, expect, it } from "vitest";

import { boxesTouch, contactFault, touching } from "./contact";

const car = { x: 0, z: 0, heading: 0, length: 4.2, width: 1.8 };
const piece = (x: number, z: number, heading = 0): Piece => ({
  id: "p",
  kind: "cone",
  colour: "plain",
  pose: { x, z, heading },
  locked: false,
  by: "host",
});

describe("the driven car and the pieces", () => {
  it("touches what is in front, not what is beside it", () => {
    // Heading 0 is north (z goes down): the nose is at z = -2.1.
    expect(touching(car, [piece(0, -2.3)])).not.toBeNull();
    expect(touching(car, [piece(0, -3)])).toBeNull();
    expect(touching(car, [piece(1.3, 0)])).toBeNull();
  });

  it("turned boxes: a car across the road touches, one alongside does not", () => {
    const across = { ...car, x: 0, z: -2.5, heading: Math.PI / 2 };
    expect(boxesTouch(car, across)).toBe(true);
    const alongside = { ...car, x: 2.2 };
    expect(boxesTouch(car, alongside)).toBe(false);
  });

  it("names what was hit", () => {
    expect(contactFault("flipped-car")).toBe("collision");
    expect(contactFault("pedestrian")).toBe("hit_a_pedestrian");
    expect(contactFault("triangle")).toBe("hit_an_obstacle");
  });
});
