import { lanePoint, parkingBays } from "@workspace/board-core/full-board";
import {
  laneBearing,
  RING_LANE_W,
  RING_OUTER_R,
} from "@workspace/board-core/geometry";
import { network } from "@workspace/board-core/network";
import { describe, expect, it } from "vitest";

import { emptyBoard, type Piece } from "./board";
import {
  footprint,
  freeSpot,
  GAP,
  headingAt,
  inLane,
  inTheWay,
  parkingFault,
  passingObstruction,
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

describe("a vehicle put down by the road's rules (inLane)", () => {
  const turn = (a: number) => Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
  const sameWay = (a: number, b: number) => turn(a - b) < 1e-6;

  it("on an arm: in the middle of its lane, facing that side's traffic", () => {
    for (const id of ["S", "W", "N", "E"] as const) {
      for (const side of ["approach", "exit"] as const) {
        const middle = lanePoint(id, side, 1, 30);
        // held a little off the lane's middle and facing the wrong way
        const put = inLane("car", {
          x: middle.x + 0.4,
          z: middle.z - 0.3,
          heading: laneBearing(id, side) + Math.PI,
        });
        expect(sameWay(put.heading, laneBearing(id, side))).toBe(true);
        const off = Math.hypot(put.x - middle.x, put.z - middle.z);
        // centred across the lane (it may slide along it)
        const fx = Math.sin(put.heading);
        const fz = -Math.cos(put.heading);
        const across = Math.abs(
          (put.x - middle.x) * -fz + (put.z - middle.z) * fx,
        );
        expect(across).toBeLessThan(1e-6);
        expect(off).toBeLessThan(0.6);
      }
    }
  });

  it("taken to the other side of the road, it turns round", () => {
    const there = lanePoint("S", "approach", 1, 30);
    const back = lanePoint("S", "exit", 1, 30);
    const a = inLane("car", { ...there, heading: 0 });
    const b = inLane("car", { ...back, heading: a.heading });
    expect(turn(a.heading - b.heading)).toBeCloseTo(Math.PI, 6);
  });

  it("on the roundabout: round it the Kenyan way, in a lane's middle", () => {
    const r = RING_OUTER_R - 0.3;
    const at = { x: r, z: 0, heading: 0 };
    const put = inLane("car", at);
    expect(sameWay(put.heading, headingAt(at.x, at.z))).toBe(true);
    expect(Math.hypot(put.x, put.z)).toBeCloseTo(
      RING_OUTER_R - RING_LANE_W / 2,
      6,
    );
  });

  it("on the two-way road: each lane its own way", () => {
    const lanes = network().roadLanes.filter((l) => l.road === "two_way");
    expect(lanes.length).toBeGreaterThanOrEqual(2);
    for (const lane of lanes) {
      const fx = Math.sin(lane.heading);
      const fz = -Math.cos(lane.heading);
      const mid = {
        x: lane.a.x + fx * (lane.length / 2),
        z: lane.a.z + fz * (lane.length / 2),
      };
      const put = inLane("car", { ...mid, heading: lane.heading + Math.PI });
      expect(sameWay(put.heading, lane.heading)).toBe(true);
    }
  });

  it("a cone faces the lane but stays where it was put", () => {
    const middle = lanePoint("S", "approach", 1, 30);
    const at = { x: middle.x + 0.4, z: middle.z, heading: 2 };
    const put = inLane("cone", at);
    expect(put.x).toBe(at.x);
    expect(sameWay(put.heading, laneBearing("S", "approach"))).toBe(true);
  });

  it("slid for room into the next lane, it faces that lane's traffic", () => {
    const middle = lanePoint("S", "approach", 1, 30);
    const pose = inLane("car", { ...middle, heading: 0 });
    // fill the lane for metres either way, so it must go beside
    const pieces = Array.from({ length: 13 }, (_, i) => {
      const fx = Math.sin(pose.heading);
      const fz = -Math.cos(pose.heading);
      const d = (i - 6) * 5;
      return car(`c${i}`, pose.x + fx * d, pose.z + fz * d);
    }).map((p) => ({ ...p, pose: { ...p.pose, heading: pose.heading } }));
    const spot = freeSpot({ pieces }, "car", null, pose);
    expect(spot).not.toBeNull();
    expect(sameWay(spot!.heading, headingAt(spot!.x, spot!.z))).toBe(true);
  });
});

describe("going round an obstruction (passingObstruction)", () => {
  const lane = inLane("car", {
    ...lanePoint("S", "approach", 1, 40),
    heading: 0,
  });
  const fx = Math.sin(lane.heading);
  const fz = -Math.cos(lane.heading);
  const ahead = (d: number) => ({
    x: lane.x + fx * d,
    z: lane.z + fz * d,
    heading: lane.heading,
  });
  const wreck = (kind: Piece["kind"], d: number): Piece => ({
    ...car("w", 0, 0),
    kind,
    pose: ahead(d),
  });
  const driver = ahead(-15);

  it("from a little before an upside-down car until past it", () => {
    const pieces = [wreck("flipped-car", 0)];
    expect(passingObstruction(driver, pieces)).toBe(true);
    expect(passingObstruction(ahead(5), pieces)).toBe(true);
    expect(passingObstruction(ahead(-40), pieces)).toBe(false);
    expect(passingObstruction(ahead(20), pieces)).toBe(false);
  });

  it("a broken-down car and cones block a lane too; a moving car does not", () => {
    expect(passingObstruction(driver, [wreck("broken-down", 0)])).toBe(true);
    expect(passingObstruction(driver, [wreck("cone", 0)])).toBe(true);
    expect(passingObstruction(driver, [wreck("car", 0)])).toBe(false);
  });

  it("not one in the lane coming the other way", () => {
    const other = inLane("car", {
      ...lanePoint("S", "exit", 1, 40),
      heading: 0,
    });
    const piece: Piece = {
      ...car("w", 0, 0),
      kind: "flipped-car",
      pose: other,
    };
    // driving up its own side, toward the wreck on the other
    expect(passingObstruction(driver, [piece])).toBe(false);
  });
});
