import { parkingBays } from "@workspace/board-core/full-board";
import { describe, expect, it } from "vitest";

import { emptyBoard, type Piece } from "./board";
import {
  footprint,
  freeSpot,
  GAP,
  inTheWay,
  parkingFault,
  whyNoSpot,
} from "./footprint";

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

describe("the car park", () => {
  const bay = (id: string) => parkingBays().find((b) => b.id === id)!;
  const near = (id: string) => ({
    x: bay(id).pose.x + 0.8,
    z: bay(id).pose.z - 0.6,
    heading: 0,
  });

  it("a car dropped in a bay parks squarely in it, nose in", () => {
    expect(freeSpot(emptyBoard(), "car", null, near("left:3"))).toEqual(
      bay("left:3").pose,
    );
    expect(
      freeSpot(emptyBoard(), "broken-down", "hatchback", near("right:5")),
    ).toEqual(bay("right:5").pose);
  });

  it("a bay taken sends the car to the nearest free one in its row", () => {
    const taken = { ...car("a", 0, 0), pose: bay("left:3").pose };
    const spot = freeSpot({ pieces: [taken] }, "car", null, near("left:3"))!;
    expect(["left:2", "left:4"].map((id) => bay(id).pose)).toContainEqual(spot);
  });

  it("an angle bay takes no van or lorry; a flush box takes a lorry", () => {
    // Held across the bay, its tail over the grass: still a bay question.
    const across = { ...near("left:2"), heading: Math.PI / 2 };
    expect(whyNoSpot("car", "lorry", across)).toBe("too_big");
    for (const model of ["lorry", "van"] as const) {
      expect(freeSpot(emptyBoard(), "car", model, near("left:2"))).toBeNull();
      expect(whyNoSpot("car", model, near("left:2"))).toBe("too_big");
    }
    expect(freeSpot(emptyBoard(), "car", "lorry", near("flush:1"))).toEqual(
      bay("flush:1").pose,
    );
  });

  it("the bare corner at the end of a row takes no vehicle, a cone yes", () => {
    const corner = { x: 31, z: -21, heading: 0 };
    expect(freeSpot(emptyBoard(), "car", null, corner)).toBeNull();
    expect(whyNoSpot("car", null, corner)).toBe("not_a_bay");
    expect(freeSpot(emptyBoard(), "cone", null, corner)).toEqual(corner);
  });

  it("a car in a bay stands square; one in the aisle stays out of the bays", () => {
    const crooked = { ...bay("right:2").pose, heading: 0 };
    expect(
      parkingFault("car", null, { ...crooked, length: 4.2, width: 1.8 }),
    ).toBe("not_a_bay");
    const aisle = { x: 39.7, z: -50, heading: 0 };
    expect(freeSpot(emptyBoard(), "car", null, aisle)).toEqual(aisle);
    // Pushed against the row, it stays in the aisle, never across a line.
    expect(
      parkingFault("car", null, {
        x: 33,
        z: -50,
        heading: 0,
        length: 4.2,
        width: 1.8,
      }),
    ).toBe("not_a_bay");
  });
});
