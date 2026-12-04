import { describe, expect, it } from "vitest";

import { runPlan } from "../../../../test/support/run-plan";
import { METRE } from "./drive";

const east = (y: number) => [
  { x: 0, y },
  { x: 3000, y },
];

describe("the traffic physics", () => {
  it("brings a car to rest with its nose at the line", async () => {
    const line = 600;
    const run = await runPlan({
      input: {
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
      },
    });
    const end = run.tracks.you!.at(-1)!;
    const nose = end.x + (3.94 / 2) * METRE;
    expect(Math.abs(nose - line)).toBeLessThan(0.6 * METRE);
    expect(run.speeds.you).toBeLessThan(0.1);
    // Never harder than the tyres allow (μg ≈ 7.8 m/s²), measured over
    // fifths of a second.
    const xs = run.tracks.you!.map((k) => k.x / METRE);
    const w = 12;
    const v = xs.slice(w).map((x, i) => ((x - xs[i]!) * 60) / w);
    const a = v.slice(w).map((s, i) => ((s - v[i]!) * 60) / w);
    expect(Math.min(...a)).toBeGreaterThan(-9);
  });

  it("keeps a following car off the one stopped ahead", async () => {
    const run = await runPlan({
      input: {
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
      },
    });
    expect(run.crashes).toEqual([]);
    expect(run.closest!.gap).toBeGreaterThan(0.5);
  });

  it("lets a driver who is not looking run into it, and both feel it", async () => {
    const run = await runPlan({
      input: {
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
      },
    });
    expect(run.crashes.length).toBeGreaterThan(0);
    expect(run.crashes[0]!.a === "you" || run.crashes[0]!.b === "you").toBe(
      true,
    );
    // The car that was hit is shoved forward.
    const them = run.tracks.them!;
    expect(them.at(-1)!.x).toBeGreaterThan(them[0]!.x + 5);
  });

  it("takes a corner on an arc, heading round it", async () => {
    const run = await runPlan({
      input: {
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
      },
    });
    const track = run.tracks.you!;
    const end = track.at(-1)!;
    // Heading west at the end (±180), having turned through the left.
    expect(Math.abs(Math.abs(end.r!) - 180)).toBeLessThan(12);
    expect(Math.abs(end.y - 130)).toBeLessThan(12);
    // No step turns by more than a car can in a sixtieth of a second.
    const turns = track
      .slice(1)
      .map((k, i) => Math.abs((k.r ?? 0) - (track[i]!.r ?? 0)));
    expect(Math.max(...turns)).toBeLessThan(8);
  });

  it("comes out the same twice on one machine", async () => {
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
    // Live physics is the same on one phone, run to run (owner,
    // 2026-12-04: not byte for byte across phones): within a hair.
    const a = await runPlan({ input: { seconds: 4, actors } });
    const b = await runPlan({ input: { seconds: 4, actors } });
    expect(b.crashes.length).toBe(a.crashes.length);
    expect(b.tracks.you!.at(-1)!.x).toBeCloseTo(a.tracks.you!.at(-1)!.x, 1);
    expect(b.tracks.them!.at(-1)!.x).toBeCloseTo(a.tracks.them!.at(-1)!.x, 1);
  });
});

describe("the physics' extras for scenes drawn to their own scale", () => {
  const road = (y: number) => [
    { x: -500, y },
    { x: 5000, y },
  ];

  it("holds an emergency stop to its stated rate (v²/2a after the reaction)", async () => {
    const v = 20;
    const run = await runPlan({
      input: {
        seconds: 8,
        metre: 2.6,
        size: 5,
        actors: [
          {
            id: "you",
            kind: "car",
            path: road(0),
            from: 500,
            speed: v,
            cruise: v,
            brakeAt: { t: 0.75, decel: 5 },
          },
        ],
      },
    });
    const track = run.tracks.you!;
    const metres = (track.at(-1)!.x - track[0]!.x) / 2.6;
    expect(Math.abs(metres - (v * 0.75 + (v * v) / 10))).toBeLessThan(1);
    expect(run.speeds.you).toBe(0);
  });

  it("brakes for a line only a reaction time after it appears", async () => {
    const run = await runPlan({
      input: {
        seconds: 1.2,
        actors: [
          {
            id: "you",
            kind: "car",
            path: road(0),
            from: 500,
            speed: 10,
            cruise: 10,
            reaction: 0.75,
            stops: [{ at: 680, hold: Infinity, after: 0.2, rate: 5 }],
          },
        ],
      },
    });
    const k = run.tracks.you!;
    // Still at speed just before 0.95 s, slowing after.
    const speedAt = (t: number) => {
      const i = k.findIndex((key) => key.t >= t);
      return (k[i + 1]!.x - k[i]!.x) * 60;
    };
    expect(speedAt(0.9) / METRE).toBeGreaterThan(9.8);
    expect(speedAt(1.13) / METRE).toBeLessThan(9.6);
  });

  it("lets a car shove a crate it hits", async () => {
    const run = await runPlan({
      input: {
        seconds: 3,
        actors: [
          {
            id: "you",
            kind: "car",
            path: road(0),
            from: 500,
            speed: 12,
            cruise: 12,
            looks: false,
          },
          { id: "crate", kind: "crate", path: road(0), from: 700, cruise: 0 },
        ],
      },
    });
    expect(run.crashes.some((c) => c.a === "crate" || c.b === "crate")).toBe(
      true,
    );
    const crate = run.tracks.crate!;
    expect(crate.at(-1)!.x).toBeGreaterThan(crate[0]!.x + 20);
  });
});

describe("timetabled traffic", () => {
  const east = [
    { x: 0, y: 100 },
    { x: 3000, y: 100 },
  ];

  it("waits at its line until its time, however early it got there", async () => {
    const run = await runPlan({
      input: {
        seconds: 8,
        actors: [
          {
            id: "you",
            kind: "car",
            path: east,
            from: 100,
            speed: 6,
            cruise: 6,
            stops: [{ at: 300, hold: 0, until: 5 }],
          },
        ],
      },
    });
    const track = run.tracks.you!;
    const at4 = track.find((k) => k.t >= 4)!;
    const at45 = track.find((k) => k.t >= 4.5)!;
    expect(at45.x).toBeCloseTo(at4.x, 1);
    expect(track.at(-1)!.x).toBeGreaterThan(at4.x + 10);
  });

  it("is not on the road, for anything to hit, until it enters", async () => {
    const run = await runPlan({
      input: {
        seconds: 4,
        actors: [
          // Parked where the other passes, but only from 3 s.
          {
            id: "late",
            kind: "car",
            path: east,
            from: 200,
            cruise: 0,
            enters: 3,
          },
          {
            id: "you",
            kind: "car",
            path: east,
            from: 0,
            speed: 12,
            cruise: 12,
          },
        ],
      },
    });
    expect(run.crashes).toEqual([]);
    // It drove straight through the place, at speed.
    expect(run.tracks.you!.find((k) => k.t >= 2)!.x).toBeGreaterThan(200);
  });

  it("taking a corner, minds the road it takes, not what is past its nose", async () => {
    const corner = [
      { x: 160, y: 400 },
      { x: 160, y: 170 },
      { x: -600, y: 170 },
    ];
    // Parked straight ahead of the corner, off the way round it.
    const parked = {
      id: "parked",
      kind: "car" as const,
      path: [
        { x: 160, y: 60 },
        { x: 160, y: -600 },
      ],
      cruise: 0,
    };
    const drive = async (sees?: "path") =>
      await runPlan({
        input: {
          seconds: 6,
          actors: [
            parked,
            {
              id: "you",
              kind: "car",
              path: corner,
              from: 60,
              speed: 5,
              cruise: 5,
              sees,
            },
          ],
        },
      });
    const along = await drive("path");
    expect(along.crashes).toEqual([]);
    expect(along.tracks.you!.at(-1)!.x).toBeLessThan(40);
  });
});
