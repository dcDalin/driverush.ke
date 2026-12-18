import { describe, expect, it } from "vitest";

import {
  FILM,
  FILM_MOMENTS,
  FILM_SIGNALS,
  LORRY_TRACK,
  MINE,
  PERIOD,
  STRIP,
  THEIRS,
} from "./keep-left-film";
import { ROAD_SPEED } from "./overtake";
import { KIND, METRE } from "./sim/drive";
import type { Track } from "./sim/track";

type Foot = { x: number; y: number; r: number; l: number; w: number };

/** How far two footprints are into each other (m); ≤ 0 apart. */
function into(a: Foot, b: Foot): number {
  let least = Infinity;
  for (const deg of [a.r, a.r + 90, b.r, b.r + 90]) {
    const ax = Math.cos((deg * Math.PI) / 180);
    const ay = Math.sin((deg * Math.PI) / 180);
    const reach = (f: Foot) => {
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
  let i = 0;
  while (i < track.length - 1 && track[i + 1]!.t <= t) i += 1;
  const a = track[i]!;
  const b = track[i + 1] ?? a;
  const f = b.t > a.t ? Math.min(1, (t - a.t) / (b.t - a.t)) : 0;
  return {
    x: a.x + (b.x - a.x) * f,
    y: a.y + (b.y - a.y) * f,
    r: (a.r ?? 0) + ((b.r ?? 0) - (a.r ?? 0)) * f,
    shown: (a.o ?? 1) > 0.5,
  };
}

const everyone = [
  ...FILM,
  { id: "lorry", kind: "lorry" as const, track: LORRY_TRACK },
];
const times = Array.from({ length: Math.round(PERIOD * 60) }, (_, i) => i / 60);

describe("the keep-left film", () => {
  it("repeats in whole strips of the roadside, so its loop has no seam", () => {
    expect((ROAD_SPEED * PERIOD) % STRIP).toBeCloseTo(0, 6);
  });

  it("ends each cycle where it starts (on the road that moved on)", () => {
    for (const actor of everyone) {
      const first = actor.track[0]!;
      const last = actor.track[actor.track.length - 1]!;
      expect(last.t).toBeCloseTo(PERIOD, 2);
      expect(last.x - first.x).toBeCloseTo(ROAD_SPEED * PERIOD, 0);
      expect(last.y).toBeCloseTo(first.y, 1);
      expect(last.o ?? 1).toBe(first.o ?? 1);
    }
  });

  it("never draws anyone into anyone", () => {
    let worst = { depth: -Infinity, what: "" };
    for (const t of times) {
      const feet = everyone.flatMap((actor) => {
        const p = at(actor.track, t);
        if (!p.shown) return [];
        const { length, breadth } = KIND[actor.kind];
        return [
          { id: actor.id, x: p.x, y: p.y, r: p.r, l: length, w: breadth },
        ];
      });
      for (let i = 0; i < feet.length; i += 1) {
        for (let j = i + 1; j < feet.length; j += 1) {
          const depth = into(feet[i]!, feet[j]!);
          if (depth > worst.depth) {
            worst = {
              depth,
              what: `${feet[i]!.id}/${feet[j]!.id} at ${t.toFixed(2)}`,
            };
          }
        }
      }
    }
    // At least 30 cm apart, all the way round.
    expect(worst.depth, worst.what).toBeLessThan(-0.3);
  });

  it("only pulls out when nothing is coming in the view ahead", () => {
    const you = FILM.find((a) => a.id === "you")!.track;
    for (const t of times) {
      const me = at(you, t);
      if (!me.shown || me.y < (MINE + THEIRS) / 2 - 12) continue;
      const pictureX = (x: number) => x - ROAD_SPEED * t;
      for (const actor of FILM) {
        if (actor.id === "you") continue;
        const p = at(actor.track, t);
        if (!p.shown || Math.abs(p.y - THEIRS) > 4) continue;
        // Out in their half: nothing of theirs between you and the far end.
        expect(pictureX(p.x) < pictureX(me.x) - 60 || pictureX(p.x) > 440).toBe(
          true,
        );
      }
    }
  });

  it("keeps everyone going your way in the left half", () => {
    for (const actor of FILM.filter((a) => a.id === "boda")) {
      for (const t of times) {
        const p = at(actor.track, t);
        if (p.shown) expect(p.y).toBeLessThan(80);
      }
    }
  });

  it("teaches its moments while they happen", () => {
    const you = FILM.find((a) => a.id === "you")!.track;
    expect(at(you, FILM_MOMENTS.oncoming).y).toBeCloseTo(MINE, 0);
    expect(at(you, FILM_MOMENTS.out + 0.6).y).toBeGreaterThan(MINE + 10);
    expect(at(you, FILM_MOMENTS.back + 0.4).y).toBeLessThan(MINE + 6);
  });

  it("signals before each move: right before out, left before back in", () => {
    const you = FILM.find((a) => a.id === "you")!.track;
    const [right, left] = FILM_SIGNALS;
    // Out (the car leaves its lane) once the right signal has been on a while.
    const out = times.find((t) => at(you, t).y > MINE + 2)!;
    expect(out - right.from).toBeGreaterThan(1);
    expect(right.to).toBeGreaterThan(out);
    // Back in once the left one has been on a while.
    const back = times.find((t) => t > out + 1 && at(you, t).y < THEIRS - 2)!;
    expect(back - left.from).toBeGreaterThan(0.5);
  });
});
