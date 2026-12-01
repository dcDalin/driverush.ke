import { describe, expect, it } from "vitest";

import { CROSSING, crossingRun } from "./crossing-physics";
import { METRE, simulate } from "./sim/drive";

const NOSE = (3.94 / 2) * METRE;

describe("the crossing, played by the physics", () => {
  it("stops before the stripes and waits till the child is over", () => {
    const run = crossingRun("stop");
    expect(run.flag).toBeNull();
    const you = run.tracks.you;
    const child = run.tracks.walker;
    const stopped = you.find((k, i) => i > 0 && k.x === you[i - 1]!.x)!;
    expect(stopped.x + NOSE).toBeLessThanOrEqual(CROSSING.zebra.x);
    // It moves off again only once he is across the road.
    const off = you.findIndex(
      (k, i) => k.t > stopped.t && k.x > stopped.x + 0.5 && i > 0,
    );
    expect(child[off]!.y).toBeGreaterThan(125);
  });

  it("drives through: he jumps back, a near miss and no more", () => {
    const run = crossingRun("through");
    expect(run.flag?.text).toBe("Near miss");
    const child = run.tracks.walker;
    expect(child.at(-1)!.y).toBeLessThanOrEqual(CROSSING.kerb);
  });

  it("brakes late and stops with its nose on the stripes", () => {
    const run = crossingRun("on");
    expect(run.flag?.text).toBe("Stopped on the crossing");
    const end = run.tracks.you.at(-1)!;
    expect(end.x + NOSE).toBeGreaterThan(CROSSING.zebra.x);
    expect(end.x + NOSE).toBeLessThan(CROSSING.zebra.x + CROSSING.zebra.width);
    // Hard braking: well past the comfortable rate, within what tyres give.
    const xs = run.tracks.you.map((k) => k.x / METRE);
    const w = 6;
    const v = xs.slice(w).map((x, i) => ((x - xs[i]!) * 30) / w);
    const a = v.slice(w).map((s, i) => ((s - v[i]!) * 30) / w);
    expect(Math.min(...a)).toBeLessThan(-5);
    expect(Math.min(...a)).toBeGreaterThan(-9);
    // He walks round the bonnet, and nobody is touched.
    expect(run.tracks.walker.at(-1)!.y).toBeGreaterThan(125);
  });

  it("is the same every time", () => {
    const again = (o: "stop" | "through" | "on") =>
      simulate({
        seconds: 3,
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
            looks: o !== "through",
          },
          {
            id: "child",
            kind: "walker",
            path: [
              { x: 252, y: 31 },
              { x: 252, y: 140 },
            ],
            cruise: 2,
          },
        ],
      });
    expect(again("through")).toEqual(again("through"));
  });

  it("a walker is felt but does not shove a car", () => {
    const run = simulate({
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
    });
    expect(run.crashes.length).toBeGreaterThan(0);
    // The child is still where she stood.
    const child = run.tracks.child!;
    expect(child.at(-1)!.y).toBeCloseTo(child[0]!.y, 1);
  });
});
