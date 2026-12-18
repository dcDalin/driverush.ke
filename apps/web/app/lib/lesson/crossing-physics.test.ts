import { describe, expect, it } from "vitest";

import { runPlan } from "../../../test/support/run-plan";
import { CROSSING, crossingPlan } from "./crossing-physics";
import { METRE } from "./sim/drive";

const NOSE = (3.94 / 2) * METRE;

/** Speeds (m/s) and accelerations (m/s²) along x, smoothed over `w` samples a side (60 Hz). */
function motion(xs: readonly number[], w = 12) {
  const v = xs.slice(w).map((x, i) => ((x - xs[i]!) * 60) / w);
  const a = v.slice(w).map((s, i) => ((s - v[i]!) * 60) / w);
  return { v, a };
}

describe("the crossing, played by the physics", () => {
  it("stops before the stripes and waits till the child is over", async () => {
    const run = await runPlan(crossingPlan("stop"));
    expect(run.flag).toBeNull();
    const you = run.tracks.you!;
    const child = run.tracks.child!;
    const stopped = you.find(
      (k, i) => i > 0 && k.t > 0.3 && Math.abs(k.x - you[i - 1]!.x) < 0.01,
    )!;
    expect(stopped.x + NOSE).toBeLessThanOrEqual(CROSSING.zebra.x + 1);
    // It moves off again only once the child is across the road.
    const off = you.findIndex(
      (k, i) => k.t > stopped.t && k.x > stopped.x + 0.5 && i > 0,
    );
    expect(child[off]!.y).toBeGreaterThan(125);
    // The verdict waits for the car at rest at its line.
    expect(run.moment).toBeCloseTo(stopped.t, 0);
  });

  it("drives through: the child jumps back, a near miss and no more", async () => {
    const run = await runPlan(crossingPlan("through"));
    expect(run.crashes).toEqual([]);
    expect(run.flag?.text).toBe("Near miss");
    expect(run.tracks.child!.at(-1)!.y).toBeLessThanOrEqual(CROSSING.kerb);
  });

  it("brakes late and stops with its nose on the stripes", async () => {
    const run = await runPlan(crossingPlan("on"));
    expect(run.flag?.text).toBe("Stopped on the crossing");
    const end = run.tracks.you!.at(-1)!;
    expect(end.x + NOSE).toBeGreaterThan(CROSSING.zebra.x);
    expect(end.x + NOSE).toBeLessThan(CROSSING.zebra.x + CROSSING.zebra.width);
    // Hard braking: well past the comfortable rate, within what tyres give.
    const { a } = motion(run.tracks.you!.map((k) => k.x / METRE));
    expect(Math.min(...a)).toBeLessThan(-5);
    expect(Math.min(...a)).toBeGreaterThan(-9.5);
    // The child walks round the bonnet, and nobody is touched.
    expect(run.crashes).toEqual([]);
    expect(run.tracks.child!.at(-1)!.y).toBeGreaterThan(125);
  });

  it("says what happened only once it has", async () => {
    // Half a second in, the car driving through has not reached the child.
    const early = await runPlan(crossingPlan("through"), 0.5);
    expect(early.flag).toBeNull();
    expect(early.done).toBe(false);
  });

  it("comes out the same twice on one machine, within a hair", async () => {
    const a = await runPlan(crossingPlan("through"));
    const b = await runPlan(crossingPlan("through"));
    expect(b.flag).toEqual(a.flag);
    const end = (r: typeof a) => r.tracks.you!.at(-1)!;
    expect(end(b).x).toBeCloseTo(end(a).x, 1);
  });

  it("a walker is felt but does not shove a car", async () => {
    const run = await runPlan({
      input: {
        seconds: 4,
        actors: [
          {
            id: "you",
            kind: "car",
            path: [
              { x: 0, y: 62 },
              { x: 900, y: 62 },
            ],
            speed: 8,
            cruise: 8,
            looks: false,
          },
          {
            id: "child",
            kind: "walker",
            path: [
              { x: 200, y: 40 },
              { x: 200, y: 140 },
            ],
            cruise: 0,
            waitFor: 0,
            from: 22,
          },
        ],
      },
    });
    expect(run.crashes.length).toBeGreaterThan(0);
    // The child is still where she stood.
    const child = run.tracks.child!;
    expect(child.at(-1)!.y).toBeCloseTo(child[0]!.y, 1);
  });
});
