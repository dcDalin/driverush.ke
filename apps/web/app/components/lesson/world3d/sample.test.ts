import { describe, expect, it } from "vitest";

import { METRE } from "~/lib/lesson/sim/drive";
import type { Track } from "~/lib/lesson/sim/track";

import { emptyPose, poseAt } from "./sample";

const at = (track: Track, t: number, pose?: number[]) =>
  poseAt(track, pose, t, emptyPose(), METRE);
const deg = (radians: number) => (radians * 180) / Math.PI;

describe("a pose read off a track", () => {
  it("turns the short way between two headings either side of west", () => {
    // A run's samples flip from 179.9° to -179.9° going west: the car must
    // not spin round through east between them.
    const track: Track = [
      { t: 0, x: 0, y: 0, r: 179 },
      { t: 1 / 60, x: -2, y: 0, r: -179 },
    ];
    const pose = new Array(12).fill(0);
    const h = deg(at(track, 1 / 120, pose).heading);
    expect(Math.abs(Math.abs(h) - 180)).toBeLessThan(0.01);
  });

  it("slows to rest at a steady rate on an ease-out stretch", () => {
    const track: Track = [
      { t: 0, x: 0, y: 0, r: 0, ease: "ease-out" },
      { t: 2, x: 100, y: 0, r: 0 },
    ];
    // Three quarters of the way in time, 15/16 of the way along.
    expect(at(track, 1.5).x * METRE).toBeCloseTo(93.75, 1);
  });

  it("points a hand-made car the way it goes, never sideways", () => {
    // Keys that keep the nose east while the car moves north-east.
    const track: Track = [
      { t: 0, x: 0, y: 0, r: 0 },
      { t: 1, x: 100, y: 100, r: 0 },
    ];
    expect(deg(at(track, 0.5).heading)).toBeCloseTo(45, 0);
  });

  it("keeps the nose where the keys say while it stands", () => {
    const track: Track = [
      { t: 0, x: 0, y: 0, r: 30 },
      { t: 1, x: 0, y: 0, r: 30 },
    ];
    const p = at(track, 0.5);
    expect(deg(p.heading)).toBeCloseTo(30, 5);
    expect(p.steer).toBe(0);
  });

  it("turns the front wheels into a hand-made bend, right for right", () => {
    // East, then a quarter turn toward +y (clockwise: right).
    const track: Track = [
      { t: 0, x: 0, y: 0, r: 0 },
      { t: 1, x: 80, y: 0, r: 0 },
      { t: 2, x: 120, y: 40, r: 90 },
      { t: 3, x: 120, y: 120, r: 90 },
    ];
    expect(at(track, 0.4).steer).toBeCloseTo(0, 3);
    // Round the corner at each key, over a short stretch either side.
    expect(at(track, 1).steer).toBeGreaterThan(0.05);
    expect(at(track, 2).steer).toBeGreaterThan(0.05);
  });

  it("reads a track drawn in a moving frame as the car truly goes", () => {
    // Drawn beside a lorry doing 80 units a second: straight on the road,
    // though it stands still in the picture.
    const track: Track = [
      { t: 0, x: 0, y: 0, r: 0 },
      { t: 1, x: 0, y: 0, r: 0 },
    ];
    const p = poseAt(track, undefined, 0.5, emptyPose(), METRE, {
      x: 80,
      y: 0,
    });
    expect(deg(p.heading)).toBeCloseTo(0, 3);
  });
});
