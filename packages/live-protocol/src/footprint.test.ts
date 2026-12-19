import { describe, expect, it } from "vitest";

import { emptyBoard, type Piece } from "./board";
import { footprint, freeSpot, GAP, inTheWay } from "./footprint";

const car = (
  id: string,
  x: number,
  z: number,
  model?: Piece["model"],
): Piece => ({
  id,
  kind: "car",
  colour: "blue",
  ...(model ? { model } : {}),
  pose: { x, z, heading: 0 },
  locked: false,
  by: "host",
});

describe("footprints", () => {
  it("a vehicle is its model's size, a saloon when it says none", () => {
    expect(footprint("car").length).toBeCloseTo(4.2);
    expect(footprint("car", "lorry").length).toBe(6);
    expect(footprint("flipped-car", "van").width).toBe(1.85);
    expect(footprint("cone").length).toBeLessThan(1);
  });

  it("a cone beside a car, clear of its gap, is not in the way", () => {
    const board = { pieces: [car("a", 0, 0)] };
    expect(
      inTheWay(board, {
        x: 0.9 + GAP + 0.4,
        z: 0,
        heading: 0,
        length: 0.7,
        width: 0.7,
      }),
    ).toBeNull();
    expect(
      inTheWay(board, { x: 1, z: 0, heading: 0, length: 0.7, width: 0.7 }),
    ).toMatchObject({ id: "a" });
  });
});

describe("freeSpot", () => {
  it("is where it was asked for when there is room", () => {
    const pose = { x: 6, z: 40, heading: 0 };
    expect(freeSpot(emptyBoard(), "car", null, pose)).toEqual(pose);
  });

  it("refuses a drop off the road instead of sliding it on", () => {
    const grass = { x: 20, z: 40, heading: 0 };
    expect(freeSpot(emptyBoard(), "car", null, grass)).toBeNull();
    const strip = { x: 0, z: 40, heading: 0 };
    expect(freeSpot(emptyBoard(), "car", null, strip)).toBeNull();
    expect(freeSpot(emptyBoard(), "pedestrian", null, strip)).toEqual(strip);
  });

  it("slides a car along its lane, behind or in front of the one there", () => {
    const board = { pieces: [car("a", 6, 40)] };
    const spot = freeSpot(board, "car", null, { x: 6, z: 41, heading: 0 })!;
    expect(spot.x).toBeCloseTo(6);
    expect(Math.abs(spot.z - 40)).toBeGreaterThanOrEqual(4.2 + GAP);
    expect(inTheWay(board, { ...spot, length: 4.2, width: 1.8 })).toBeNull();
  });

  it("keeps out from under the driven car", () => {
    const spot = freeSpot(
      emptyBoard(),
      "cone",
      null,
      { x: 6, z: 40, heading: 0 },
      null,
      {
        x: 6,
        z: 40,
        heading: 0,
      },
    )!;
    expect(Math.hypot(spot.x - 6, spot.z - 40)).toBeGreaterThan(2);
  });
});
