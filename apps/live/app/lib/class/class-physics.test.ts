import type { CarInput, CarState } from "@workspace/board-core/car";
import type { Piece } from "@workspace/live-protocol/board";
import { beforeAll, describe, expect, it } from "vitest";

import {
  type ClassDrive,
  loadClassPhysics,
  moved,
  startDrive,
  STEP,
  stepDrive,
  syncPieces,
} from "./class-physics";
import { defaultStart } from "./mock-class";

const GO: CarInput = { steer: 0, throttle: 1, brake: 0 };

/** The class's start, on the south approach, and a point `ahead` metres up its lane. */
function lane(ahead: number) {
  const start = defaultStart();
  return {
    car: { ...start, speed: 0, steer: 0 } as CarState,
    at: {
      x: start.x + Math.sin(start.heading) * ahead,
      z: start.z - Math.cos(start.heading) * ahead,
      heading: start.heading,
    },
  };
}

const piece = (
  id: string,
  kind: Piece["kind"],
  pose: Piece["pose"],
  extra: Partial<Piece> = {},
): Piece => ({
  id,
  kind,
  colour: "blue",
  pose,
  locked: false,
  by: "host",
  ...extra,
});

/** Drives on for `seconds`, collecting what was hit. */
function drive(d: ClassDrive, car: CarState, seconds: number, input = GO) {
  const hits = new Set<string>();
  for (let t = 0; t < seconds; t += STEP) {
    for (const id of stepDrive(d, car, input, t * 1000).hits) hits.add(id);
  }
  return hits;
}

/** How far up its lane the car got. */
const along = (car: CarState, from: CarState) =>
  (car.x - from.x) * Math.sin(from.heading) -
  (car.z - from.z) * Math.cos(from.heading);

beforeAll(() => loadClassPhysics());

describe("a class's drive, with real bodies", () => {
  it("shoves a cone out of the way and says it was hit, and where it went", () => {
    const { car, at } = lane(10);
    const start = { ...car };
    const d = startDrive(car, [piece("c", "cone", at)]);
    const hits = drive(d, car, 3);
    expect(hits).toContain("c");
    const [cone] = moved(d);
    expect(cone?.id).toBe("c");
    expect(along({ ...car, ...cone!.pose }, start)).toBeGreaterThan(10.5);
  });

  it("stops at a person: a pedestrian stands fast", () => {
    const { car, at } = lane(10);
    const start = { ...car };
    const d = startDrive(car, [piece("p", "pedestrian", at)]);
    expect(drive(d, car, 4)).toContain("p");
    expect(along(car, start)).toBeLessThan(10);
    expect(moved(d)).toEqual([]);
  });

  it("a lorry barely moves where a saloon is shoved", () => {
    const push = (model: Piece["model"]) => {
      const { car, at } = lane(12);
      const d = startDrive(car, [piece("v", "car", at, { model })]);
      drive(d, car, 4);
      const [shoved] = moved(d);
      return shoved
        ? Math.hypot(shoved.pose.x - at.x, shoved.pose.z - at.z)
        : 0;
    };
    expect(push("saloon")).toBeGreaterThan(push("lorry"));
  });

  it("takes on the board: a piece taken off is gone, one moved by hand is where it was put", () => {
    const { car, at } = lane(10);
    const start = { ...car };
    const cone = piece("c", "cone", at);
    const d = startDrive(car, [cone]);
    // Moved 30 m up the lane by someone else, then the car drives through.
    const far = lane(40).at;
    syncPieces(d, [{ ...cone, pose: far }], 0);
    expect(drive(d, car, 2)).not.toContain("c");
    // Taken off: nothing to hit.
    syncPieces(d, [], 3000);
    expect(drive(d, car, 4)).not.toContain("c");
    expect(along(car, start)).toBeGreaterThan(20);
  });
});
