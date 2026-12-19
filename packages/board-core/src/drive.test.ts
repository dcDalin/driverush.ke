import { describe, expect, it } from "vitest";

import { CAR, type CarState } from "./car";
import { carStep, keysStick, stickInput } from "./drive";

const still: CarState = { x: 0, z: 40, heading: 0, speed: 0, steer: 0 };

function run(car: CarState, x: number, y: number, seconds: number) {
  let c = car;
  for (let i = 0; i < seconds * 60; i += 1)
    c = carStep(c, stickInput(x, y), 1 / 60);
  return c;
}

describe("the flat board's car", () => {
  it("drives up the board (heading 0 is -z) to its top speed", () => {
    const c = run(still, 0, 1, 4);
    expect(c.z).toBeLessThan(still.z - 10);
    expect(Math.abs(c.x)).toBeLessThan(0.01);
    expect(c.speed).toBeCloseTo(CAR.maxSpeed, 1);
  });

  it("turns right with the stick right", () => {
    const c = run(still, 1, 1, 2);
    expect(c.x).toBeGreaterThan(0.5);
    expect(c.heading).toBeGreaterThan(0.2);
  });

  it("brakes, then reverses at walking pace", () => {
    const moving = run(still, 0, 1, 2);
    const c = run(moving, 0, -1, 4);
    expect(c.speed).toBeLessThan(0);
    expect(c.speed).toBeGreaterThanOrEqual(-CAR.reverseSpeed - 1e-9);
  });

  it("coasts to a stop when let go", () => {
    const c = run(run(still, 0, 1, 1), 0, 0, 10);
    expect(c.speed).toBe(0);
  });

  it("reads keys as a stick", () => {
    expect(
      keysStick({ up: true, down: false, left: true, right: false }),
    ).toEqual({ x: -1, y: 1 });
  });
});
