import { describe, expect, it } from "vitest";

import {
  driveDuration,
  driveEase,
  layoutRoad,
  poseAt,
  poseAtStop,
  ROAD,
} from "./road";

describe("the road's layout", () => {
  const road = layoutRoad(5, [0, 3]);

  it("puts stops down the page, alternating sides", () => {
    expect(road.stops.map((s) => s.side)).toEqual([
      "left",
      "right",
      "left",
      "right",
      "left",
    ]);
    for (let i = 1; i < road.stops.length; i += 1) {
      expect(road.stops[i]!.y).toBeGreaterThan(road.stops[i - 1]!.y);
    }
    expect(road.height).toBe(road.stops.at(-1)!.y + ROAD.bottom);
  });

  it("gives a chapter's first stop a gantry and a longer run-in", () => {
    expect(road.stops[0]!.gateY).toBeDefined();
    expect(road.stops[3]!.gateY).toBeDefined();
    expect(road.stops[1]!.gateY).toBeUndefined();
    expect(road.stops[3]!.y - road.stops[2]!.y).toBe(ROAD.step + ROAD.gate);
    expect(road.stops[2]!.y - road.stops[1]!.y).toBe(ROAD.step);
    // The gantry is above its stop, below the stop before.
    expect(road.stops[3]!.gateY!).toBeLessThan(road.stops[3]!.y);
    expect(road.stops[3]!.gateY!).toBeGreaterThan(road.stops[2]!.y);
  });

  it("knows how far along the road each stop is, in order", () => {
    expect(road.stopAt[0]).toBeCloseTo(ROAD.top);
    for (let i = 1; i < road.stopAt.length; i += 1) {
      expect(road.stopAt[i]!).toBeGreaterThan(road.stopAt[i - 1]!);
    }
    expect(road.length).toBeGreaterThan(road.stopAt.at(-1)!);
    expect(road.path.startsWith("M 112 0")).toBe(true);
  });
});

describe("a road under a horizon", () => {
  it("starts at the horizon, with everything else as far down", () => {
    const plain = layoutRoad(3, [0]);
    const scenic = layoutRoad(3, [0], 100);
    expect(scenic.path.startsWith("M 112 100")).toBe(true);
    expect(scenic.stops[0]!.y).toBe(plain.stops[0]!.y + 100);
    expect(scenic.stops[0]!.gateY).toBe(plain.stops[0]!.gateY! + 100);
    expect(scenic.height).toBe(plain.height + 100);
    // The drive from stop to stop is the same length.
    expect(scenic.stopAt[1]! - scenic.stopAt[0]!).toBeCloseTo(
      plain.stopAt[1]! - plain.stopAt[0]!,
    );
  });
});

describe("a car on the road", () => {
  const road = layoutRoad(4, [0]);

  it("parks at a stop heading down the page, in the left lane (the viewer's right)", () => {
    for (let i = 0; i < 4; i += 1) {
      const pose = poseAtStop(road, i);
      expect(pose.angle).toBeCloseTo(0, 0);
      expect(pose.x).toBeCloseTo(road.stops[i]!.x + ROAD.lane, 0);
      expect(pose.y).toBeCloseTo(road.stops[i]!.y, 0);
    }
  });

  it("moves forward all the way, never jumping, never leaving the asphalt", () => {
    const from = road.stopAt[0]!;
    const to = road.stopAt[3]!;
    let before = poseAt(road, from);
    for (let d = from + 2; d <= to; d += 2) {
      const pose = poseAt(road, d);
      expect(pose.y).toBeGreaterThanOrEqual(before.y - 0.01);
      expect(Math.hypot(pose.x - before.x, pose.y - before.y)).toBeLessThan(4);
      expect(pose.x).toBeGreaterThan(ROAD.left - ROAD.roadWidth / 2);
      expect(pose.x).toBeLessThan(ROAD.right + ROAD.roadWidth / 2);
      before = pose;
    }
  });

  it("turns towards where the road goes", () => {
    // From a left stop to a right one the road sweeps to the viewer's right:
    // a negative heading (positive is towards the viewer's left).
    const mid = (road.stopAt[0]! + road.stopAt[1]!) / 2;
    expect(poseAt(road, mid).angle).toBeLessThan(-10);
    const back = (road.stopAt[1]! + road.stopAt[2]!) / 2;
    expect(poseAt(road, back).angle).toBeGreaterThan(10);
  });

  it("stays on the road before its start and past its end", () => {
    expect(poseAt(road, -50).y).toBe(0);
    expect(poseAt(road, road.length + 50).y).toBeCloseTo(road.height);
  });
});

describe("a drive", () => {
  it("starts and ends gently", () => {
    expect(driveEase(0)).toBe(0);
    expect(driveEase(1)).toBe(1);
    expect(driveEase(0.1)).toBeLessThan(0.05);
    expect(driveEase(0.9)).toBeGreaterThan(0.95);
    expect(driveEase(0.5)).toBeCloseTo(0.5);
  });

  it("takes between 1.4 and 3.6 seconds", () => {
    expect(driveDuration(10)).toBe(1400);
    expect(driveDuration(5000)).toBe(3600);
    expect(driveDuration(300)).toBeGreaterThan(1400);
  });
});
