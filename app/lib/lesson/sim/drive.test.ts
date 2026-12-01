import { describe, expect, it } from "vitest";

import { METRE, simulate } from "./drive";

const east = (y: number) => [
  { x: 0, y },
  { x: 3000, y },
];

describe("the traffic physics", () => {
  it("brings a car to rest with its nose at the line", () => {
    const line = 600;
    const run = simulate({
      seconds: 14,
      actors: [
        {
          id: "you",
          kind: "car",
          path: east(100),
          from: 50,
          speed: 11,
          cruise: 11,
          stops: [{ at: line, hold: Infinity }],
        },
      ],
    });
    const end = run.tracks.you!.at(-1)!;
    const nose = end.x + (3.94 / 2) * METRE;
    expect(Math.abs(nose - line)).toBeLessThan(0.6 * METRE);
    expect(run.speeds.you).toBeLessThan(0.1);
    // Never harder than the tyres allow (μg ≈ 7.8 m/s²), measured over
    // fifths of a second.
    const xs = run.tracks.you!.map((k) => k.x / METRE);
    const w = 6;
    const v = xs.slice(w).map((x, i) => ((x - xs[i]!) * 30) / w);
    const a = v.slice(w).map((s, i) => ((s - v[i]!) * 30) / w);
    expect(Math.min(...a)).toBeGreaterThan(-9);
  });

  it("keeps a following car off the one stopped ahead", () => {
    const run = simulate({
      seconds: 12,
      watch: [["them", "you"]],
      actors: [
        { id: "them", kind: "car", path: east(100), from: 400, cruise: 0 },
        {
          id: "you",
          kind: "car",
          path: east(100),
          from: 0,
          speed: 12,
          cruise: 12,
        },
      ],
    });
    expect(run.crashes).toEqual([]);
    expect(run.closest!.gap).toBeGreaterThan(0.5);
  });

  it("lets a driver who is not looking run into it, and both feel it", () => {
    const run = simulate({
      seconds: 6,
      actors: [
        { id: "them", kind: "car", path: east(100), from: 300, cruise: 0 },
        {
          id: "you",
          kind: "car",
          path: east(100),
          from: 0,
          speed: 12,
          cruise: 12,
          looks: false,
        },
      ],
    });
    expect(run.crashes.length).toBeGreaterThan(0);
    expect(run.crashes[0]!.a === "you" || run.crashes[0]!.b === "you").toBe(
      true,
    );
    // The car that was hit is shoved forward.
    const them = run.tracks.them!;
    expect(them.at(-1)!.x).toBeGreaterThan(them[0]!.x + 5);
  });

  it("takes a corner on an arc, heading round it", () => {
    const run = simulate({
      seconds: 6,
      actors: [
        {
          id: "you",
          kind: "car",
          path: [
            { x: 150, y: 300 },
            { x: 150, y: 130 },
            { x: -400, y: 130 },
          ],
          speed: 5,
          cruise: 6,
        },
      ],
    });
    const track = run.tracks.you!;
    const end = track.at(-1)!;
    // Heading west at the end (±180), having turned through the left.
    expect(Math.abs(Math.abs(end.r!) - 180)).toBeLessThan(12);
    expect(Math.abs(end.y - 130)).toBeLessThan(12);
    // No step turns by more than a car can in a thirtieth of a second.
    const turns = track
      .slice(1)
      .map((k, i) => Math.abs((k.r ?? 0) - (track[i]!.r ?? 0)));
    expect(Math.max(...turns)).toBeLessThan(8);
  });

  it("is the same every time", () => {
    const actors = [
      {
        id: "them",
        kind: "matatu" as const,
        path: east(100),
        from: 300,
        cruise: 0,
      },
      {
        id: "you",
        kind: "car" as const,
        path: east(100),
        speed: 12,
        cruise: 12,
        looks: false,
      },
    ];
    expect(simulate({ seconds: 4, actors })).toEqual(
      simulate({ seconds: 4, actors }),
    );
  });
});
