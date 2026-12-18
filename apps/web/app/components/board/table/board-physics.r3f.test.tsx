/**
 * The table's bodies as `<RigidBody>`s inside `<SteppedPhysics>`, driven by
 * the drive's own step hooks: a car driven at a kerb stops at it, and a car
 * driven into another shoves it.
 */
import { CAR } from "@workspace/board-core/car";
import type { BoardChallenge } from "@workspace/board-core/challenges";
import { FREE_DRIVE } from "@workspace/board-core/challenges";
import type { Fault } from "@workspace/board-core/referee";
import * as React from "react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import {
  beginChallenge,
  car,
  drive,
  loadPhysics,
  placeCar,
  stepping,
  stick,
  stopDriving,
  view,
} from "~/lib/board/runtime";
import { FIRST_DRIVE } from "~/lib/board/warmup";

import { renderScene, settle, step } from "../../../../test/support/r3f";
import { BoardPhysics } from "./board-physics";

const DEG = Math.PI / 180;

function Table({ challenge }: { challenge: BoardChallenge }) {
  const driving = React.useRef(true);
  // Driven by the stick alone: Node has no keyboard.
  return (
    <BoardPhysics
      challenge={challenge}
      driven="saloon"
      bodiesKey={challenge.id}
      driving={driving}
      keys={false}
    />
  );
}

function run(challenge: BoardChallenge) {
  const said = { faults: [] as Fault[], small: [] as Fault[] };
  beginChallenge(challenge, {
    onFault: (fault) => said.faults.push(fault),
    onSmall: (fault) => said.small.push(fault),
    onGoal: () => {},
  });
  return said;
}

beforeAll(() => loadPhysics());
afterEach(() => {
  stopDriving();
  stick.x = 0;
  stick.y = 0;
});

describe("<BoardPhysics>", () => {
  it("stops a car driven at a kerb at the kerb", async () => {
    drive.seat = "south";
    drive.assist = false;
    const said = run(FREE_DRIVE);
    const r = await renderScene(<Table challenge={FREE_DRIVE} />);
    // Rapier compiles its WebAssembly before the bodies are handed over.
    await settle(() => stepping(), 5000);
    await step(r, 2);
    // In the parking zone's aisle, pointed at the back of a bay (east).
    placeCar({ x: 39.7, z: -50, heading: 90 * DEG });
    // Put down, the car waits for the stick to be let go once.
    await step(r, 2);
    // The stick pushed right across the screen: east, the way it faces.
    stick.x = 1;
    stick.y = 0;
    let furthest = car.x;
    for (let i = 0; i < 8; i += 1) {
      await step(r, 60);
      furthest = Math.max(furthest, car.x);
    }
    expect(furthest).toBeGreaterThan(42);
    // The back of the bay is at 53.8 metres: the car's nose stops there.
    expect(furthest).toBeLessThan(53.8 - CAR.length / 2 + 0.3);
    expect(said.small.map((fault) => fault.id)).toContain("kerb");
  });

  it("shoves another car it drives into", async () => {
    drive.seat = "south";
    drive.assist = false;
    const blocked: BoardChallenge = {
      ...FIRST_DRIVE,
      id: "test:shove",
      // A car standing in the lane, a few lengths up the road.
      otherCars: [{ x: -12 + 0.6, z: 52, heading: 0, color: "red" }],
    };
    const said = run(blocked);
    const r = await renderScene(<Table challenge={blocked} />);
    await settle(() => stepping(), 5000);
    await step(r, 2);
    const start = { ...blocked.otherCars[0]! };
    // Straight up the road, away from the south seat.
    stick.x = 0;
    stick.y = -1;
    for (let i = 0; i < 6 && said.faults.length === 0; i += 1) {
      await step(r, 30);
    }
    const shoved = view.others[0]!;
    expect(Math.hypot(shoved.x - start.x, shoved.z - start.z)).toBeGreaterThan(
      0.05,
    );
    expect(said.faults.map((fault) => fault.id)).toContain("collision");
  });

  it("starts a new attempt on the start line, the scene drawn again", async () => {
    drive.seat = "south";
    drive.assist = false;
    run(FIRST_DRIVE);
    const r = await renderScene(<Table challenge={FIRST_DRIVE} />);
    await settle(() => stepping(), 5000);
    await step(r, 2);
    const start = { x: car.x, z: car.z };
    // Up the road a few metres.
    stick.x = 0;
    stick.y = -1;
    await step(r, 90);
    stick.y = 0;
    expect(start.z - car.z).toBeGreaterThan(2);
    // "Again": the attempt starts over and the page draws the table again
    // (`startLevel`, then a render). The render must not put the car back
    // where it was last drawn.
    run(FIRST_DRIVE);
    // The same tree as `renderScene` mounted: re-rendered, not remounted.
    await r.update(
      <React.Suspense fallback={null}>
        <Table challenge={FIRST_DRIVE} />
      </React.Suspense>,
    );
    await step(r, 2);
    expect(car.z).toBeCloseTo(start.z, 1);
    expect(car.x).toBeCloseTo(start.x, 1);
  });
});
