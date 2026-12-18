import { beforeAll, describe, expect, it } from "vitest";

import { runPlan } from "../../../test/support/run-plan";
import {
  closestPass,
  convoyAfter,
  convoyStepper,
  gapIsSafe,
  judgeGo,
  nextSafe,
  PERIOD,
} from "./junction-gap";
import { junctionPlan } from "./junction-physics";
import { KIND, METRE } from "./sim/drive";
import type { Track } from "./sim/track";

describe("the junction gap task", () => {
  const samples = Array.from({ length: 400 }, (_, i) => (i / 400) * PERIOD);

  it("has a real gap to go in, and real traffic to wait for", () => {
    const safe = samples.filter(gapIsSafe).length / samples.length;
    expect(safe).toBeGreaterThan(0.1);
    expect(safe).toBeLessThan(0.5);
  });

  it("is not safe the moment the task starts (traffic is coming)", () => {
    expect(gapIsSafe(0)).toBe(false);
    expect(gapIsSafe(0.5)).toBe(false);
  });

  it("gives at least a second's window to press Go each loop", () => {
    let longest = 0;
    let run = 0;
    for (const t of samples) {
      run = gapIsSafe(t) ? run + PERIOD / samples.length : 0;
      longest = Math.max(longest, run);
    }
    expect(longest).toBeGreaterThan(1);
  });

  it("flags a too-soon press when the nearest vehicle goes by", () => {
    for (const t of samples.filter((s) => !gapIsSafe(s))) {
      const at = closestPass(t);
      expect(at).toBeGreaterThanOrEqual(0.8);
      expect(at).toBeLessThanOrEqual(2.4);
    }
    // The first car is about 1.4 s from the mouth when the task starts.
    expect(closestPass(0)).toBeCloseTo((300 - 151) / 110, 1);
  });
});

/** How far two footprints on the flat are into each other (m); ≤ 0 apart. */
function into(
  a: { x: number; y: number; r: number; l: number; w: number },
  b: { x: number; y: number; r: number; l: number; w: number },
): number {
  let least = Infinity;
  for (const deg of [a.r, a.r + 90, b.r, b.r + 90]) {
    const ax = Math.cos((deg * Math.PI) / 180);
    const ay = Math.sin((deg * Math.PI) / 180);
    const reach = (f: typeof a) => {
      const fx = Math.cos((f.r * Math.PI) / 180);
      const fy = Math.sin((f.r * Math.PI) / 180);
      return (
        (Math.abs(fx * ax + fy * ay) * f.l) / 2 +
        (Math.abs(-fy * ax + fx * ay) * f.w) / 2
      );
    };
    const apart = Math.abs((b.x - a.x) * ax + (b.y - a.y) * ay) / METRE;
    least = Math.min(least, reach(a) + reach(b) - apart);
  }
  return least;
}

function at(track: Track, t: number) {
  // The first key at or after t (keys are in time order).
  let lo = 0;
  let hi = track.length - 1;
  if (t >= track[hi]!.t) return { ...track[hi]!, r: track[hi]!.r ?? 0 };
  if (t <= track[0]!.t) return { ...track[0]!, r: track[0]!.r ?? 0 };
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (track[mid]!.t < t) lo = mid + 1;
    else hi = mid;
  }
  const a = track[lo - 1]!;
  const b = track[lo]!;
  const f = (t - a.t) / Math.max(b.t - a.t, 1e-6);
  return {
    x: a.x + (b.x - a.x) * f,
    y: a.y + (b.y - a.y) * f,
    r: (a.r ?? 0) + ((b.r ?? 0) - (a.r ?? 0)) * f,
  };
}

/** Your car's two runs, played once on the physics. */
const yours: Partial<Record<"join" | "lurch", readonly Track[number][]>> = {};
beforeAll(async () => {
  for (const play of ["join", "lurch"] as const) {
    const run = await runPlan(
      junctionPlan(play, { boda: false, traffic: false }),
    );
    yours[play] = run.tracks.you!;
  }
});

/** Your car's run, starting when Go was pressed (as the stage plays it). */
function yoursFrom(play: "join" | "lurch", pressedAt: number): Track {
  const run = yours[play]!;
  return [
    { ...run[0]!, t: 0 },
    ...run.map((k) => ({ ...k, t: k.t + pressedAt })),
  ];
}

function worstOverlap(pressedAt: number, play: "join" | "lurch") {
  const you = yoursFrom(play, pressedAt);
  const followers = convoyAfter(pressedAt, you, {
    join: play === "join",
    seconds: 25,
  });
  let worst = -Infinity;
  for (let t = pressedAt; t < pressedAt + 25; t += 1 / 30) {
    const me = at(you, t);
    const mine = { ...me, l: KIND.car.length, w: KIND.car.breadth };
    const them = followers.map((f) => {
      const p = at(f.track, t);
      return { ...p, r: 180, l: KIND[f.kind].length, w: KIND[f.kind].breadth };
    });
    for (const [i, one] of them.entries()) {
      worst = Math.max(worst, into(mine, one));
      for (const other of them.slice(i + 1))
        worst = Math.max(worst, into(one, other));
    }
  }
  return worst;
}

describe("the strip once Go is pressed", { timeout: 60_000 }, () => {
  const presses = Array.from({ length: 24 }, (_, i) => (i / 24) * PERIOD);

  it("never drives through your car or one another after a good Go", () => {
    for (const t of presses.filter((p) => judgeGo(p).good)) {
      expect(
        worstOverlap(t, "join"),
        `pressed at ${t.toFixed(2)} s`,
      ).toBeLessThan(0);
    }
  });

  it("joins at a real gap when shown the answer", () => {
    for (const t of presses) {
      const safe = nextSafe(t);
      expect(gapIsSafe(safe)).toBe(true);
      expect(worstOverlap(safe, "join")).toBeLessThan(0);
    }
  });

  it("drives the same a step at a time, as your live track is written", () => {
    const pressedAt = nextSafe(1);
    const you = yoursFrom("join", pressedAt);
    const all = convoyAfter(pressedAt, you, { join: true, seconds: 6 });
    const live = convoyStepper(pressedAt, { join: true });
    for (let t = pressedAt; t <= pressedAt + 6; t += 1 / 60) {
      // Only what has been written by then.
      live.advance(
        you.filter((k) => k.t <= t + 1 / 60),
        t,
      );
    }
    for (const [i, f] of all.entries()) {
      const g = live.followers[i]!;
      const at6 = (track: Track) => track.find((k) => k.t >= pressedAt + 5.9)!;
      expect(at6(g.track).x).toBeCloseTo(at6(f.track).x, 0);
    }
  });

  it("goes by your car's nose after a press that was too soon, never through it", () => {
    for (const t of presses.filter((p) => !judgeGo(p).good)) {
      expect(
        worstOverlap(t, "lurch"),
        `pressed at ${t.toFixed(2)} s`,
      ).toBeLessThan(0);
    }
  });
});
