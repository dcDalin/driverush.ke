import { BOUNDS } from "@workspace/board-core/full-board";
import { describe, expect, it } from "vitest";

import {
  BANNERS,
  overTable,
  planReel,
  reelPose,
  type ReelScene,
  SHOT_NAMES,
  type V,
} from "./idle-reel";

/** A car standing in the middle of the board, the learner south of it. */
const scene: ReelScene = {
  car: {
    x: (BOUNDS.x0 + BOUNDS.x1) / 2,
    z: (BOUNDS.z0 + BOUNDS.z1) / 2,
    heading: 0,
  },
  seatAngle: 0,
  aspect: 0.56,
};

const dist = (a: V, b: V) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const car = { x: scene.car.x, y: 0.6, z: scene.car.z };

/** Whether `point` is in a camera's picture (a small margin in). */
function inView(at: V, aim: V, fov: number, aspect: number, point: V) {
  const f = { x: aim.x - at.x, y: aim.y - at.y, z: aim.z - at.z };
  const fl = Math.hypot(f.x, f.y, f.z);
  const fw = { x: f.x / fl, y: f.y / fl, z: f.z / fl };
  // Right = forward × up, up = right × forward.
  const r0 = { x: -fw.z, y: 0, z: fw.x };
  const rl = Math.hypot(r0.x, r0.z);
  const right = { x: r0.x / rl, y: 0, z: r0.z / rl };
  const up = {
    x: right.y * fw.z - right.z * fw.y,
    y: right.z * fw.x - right.x * fw.z,
    z: right.x * fw.y - right.y * fw.x,
  };
  const p = { x: point.x - at.x, y: point.y - at.y, z: point.z - at.z };
  const depth = p.x * fw.x + p.y * fw.y + p.z * fw.z;
  if (depth <= 0) return false;
  const tanV = Math.tan(((fov / 2) * Math.PI) / 180);
  const x = (p.x * right.x + p.y * right.y + p.z * right.z) / depth;
  const y = (p.x * up.x + p.y * up.y + p.z * up.z) / depth;
  return Math.abs(y) <= 0.95 * tanV && Math.abs(x) <= 0.95 * tanV * aspect;
}

describe("the board's idle reel", () => {
  const plan = planReel(scene, 7);

  it("mixes its shots: never one twice running, most of them in a few rounds", () => {
    const names = plan.rounds.flatMap((r) => r.takes.map((t) => t.shot.name));
    for (let i = 1; i < names.length; i += 1) {
      expect(names[i]).not.toBe(names[i - 1]);
    }
    expect(new Set(names).size).toBeGreaterThanOrEqual(4);
    // Another draw is another reel.
    const other = planReel(scene, 8).rounds.flatMap((r) =>
      r.takes.map((t) => t.shot.name),
    );
    expect(other.join()).not.toBe(names.join());
    for (const name of names) expect(SHOT_NAMES).toContain(name);
  });

  it("starts and ends every round on the seat's view", () => {
    let start = 0;
    for (const round of plan.rounds) {
      expect(reelPose(start + 1e-6, scene, plan).weight).toBeLessThan(1e-3);
      expect(reelPose(start + round.length - 0.5, scene, plan).weight).toBe(0);
      start += round.length;
    }
  });

  /** The middle of the board, and near its edge, with a few draws each. */
  const edge: ReelScene = {
    ...scene,
    car: { x: BOUNDS.x0 + 9, z: BOUNDS.z1 - 12, heading: Math.PI / 2 },
    seatAngle: Math.PI / 2,
    aspect: 1.6,
  };
  const cases = [scene, edge].flatMap((s) =>
    [1, 2, 3, 7].map((seed) => ({ s, plan: planReel(s, seed) })),
  );

  it("never jumps, and keeps the car in the picture while it films it", () => {
    for (const { s, plan } of cases) {
      const car = { x: s.car.x, y: 0.6, z: s.car.z };
      let last = reelPose(0, s, plan);
      for (let t = 1 / 30; t < plan.length; t += 1 / 30) {
        const now = reelPose(t, s, plan);
        if (now.weight >= 1 && last.weight >= 1) {
          expect(dist(now.at, last.at) / dist(last.at, car)).toBeLessThan(0.05);
          expect(inView(now.at, now.aim, now.fov, s.aspect, car)).toBe(true);
        }
        expect(Math.abs(now.weight - last.weight)).toBeLessThan(0.05);
        last = now;
      }
    }
  });

  it("never jumps in the middle of the board either", () => {
    let last = reelPose(0, scene, plan);
    for (let t = 1 / 30; t < plan.length; t += 1 / 30) {
      const now = reelPose(t, scene, plan);
      if (now.weight >= 1 && last.weight >= 1) {
        // A small step beside how far the car is: what shows.
        expect(dist(now.at, last.at) / dist(last.at, car)).toBeLessThan(0.05);
        expect(inView(now.at, now.aim, now.fov, scene.aspect, car)).toBe(true);
      }
      expect(Math.abs(now.weight - last.weight)).toBeLessThan(0.05);
      last = now;
    }
  });

  it("stands over the table, never beyond its rim", () => {
    for (const { s, plan } of cases) {
      for (let t = 0; t < plan.length; t += 0.25) {
        const p = reelPose(t, s, plan);
        if (p.weight > 0) expect(overTable(p.at)).toBe(true);
      }
    }
  });

  it("shows the school's banner on the wall behind the car", () => {
    const plan = planReel(scene, 7, 30);
    let seen = false;
    for (let t = 0; t < plan.length; t += 0.5) {
      const p = reelPose(t, scene, plan);
      if (p.name !== "banner" || p.weight < 1) continue;
      seen = true;
      const banner = BANNERS.some((b) =>
        inView(p.at, p.aim, p.fov, scene.aspect, b),
      );
      expect(banner).toBe(true);
    }
    expect(seen).toBe(true);
  });

  it("rises over a car standing where a low shot would stand", () => {
    const nose = { x: scene.car.x, z: scene.car.z - 9 };
    const crowded: ReelScene = {
      ...scene,
      cars: [{ x: nose.x, z: nose.z, heading: 0 }],
    };
    const plan = planReel(crowded, 3, 10);
    for (let t = 0; t < plan.length; t += 0.25) {
      const p = reelPose(t, crowded, plan);
      if (p.weight <= 0) continue;
      const near = Math.hypot(p.at.x - nose.x, p.at.z - nose.z);
      if (near < 2.5) expect(p.at.y).toBeGreaterThan(2.2);
    }
  });
});
