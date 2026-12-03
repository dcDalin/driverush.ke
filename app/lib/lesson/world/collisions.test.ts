/**
 * Nothing drives through anything: every run a lesson can play (the bake
 * list) is replayed on the physics, and at every sample every pair of
 * bodies, at their real size (as the 3D draws them), must not overlap by
 * more than a contact's give. A crash is two bodies meeting, never one
 * passing into the other.
 */
import { afterAll, describe, expect, it } from "vitest";

import { type ActorKind, KIND, METRE, type SimInput } from "../sim/drive";
import { runRapier } from "../sim/engine";
import { forgetRuns, setEngine } from "../sim/runs";
import { BAKE_LIST } from "./bake-list";

/** How deep two bodies may press into each other at a contact (m). */
const GIVE = 0.3;

type Box = { x: number; y: number; a: number; hl: number; hw: number };

/** How far two boxes on the flat overlap (m; 0 when apart), by separating axes. */
function depth(p: Box, q: Box): number {
  let least = Infinity;
  for (const box of [p, q]) {
    for (const angle of [box.a, box.a + Math.PI / 2]) {
      const ax = Math.cos(angle);
      const ay = Math.sin(angle);
      const reach = (b: Box) =>
        b.hl * Math.abs(Math.cos(b.a) * ax + Math.sin(b.a) * ay) +
        b.hw * Math.abs(-Math.sin(b.a) * ax + Math.cos(b.a) * ay);
      const gap = Math.abs((q.x - p.x) * ax + (q.y - p.y) * ay);
      const overlap = reach(p) + reach(q) - gap;
      if (overlap <= 0) return 0;
      least = Math.min(least, overlap);
    }
  }
  return least;
}

type Found = { run: string; a: string; b: string; t: number; depth: number };

const seen: { bucket: string; input: SimInput; key: number }[] = [];
let bucketNow = "";
let count = 0;

afterAll(() => {
  setEngine(runRapier);
});

describe("nothing drives through anything", () => {
  it.each(Object.keys(BAKE_LIST))("%s", (bucket) => {
    bucketNow = bucket;
    const found: Found[] = [];
    forgetRuns();
    setEngine((input) => {
      const result = runRapier(input);
      seen.push({ bucket: bucketNow, input, key: (count += 1) });
      const M = input.metre ?? METRE;
      const actors = input.actors;
      const boxAt = (id: string, i: number, kind: ActorKind): Box | null => {
        const k = result.tracks[id]?.[i];
        if (!k) return null;
        const real = KIND[kind];
        return {
          x: k.x / M,
          y: k.y / M,
          a: ((k.r ?? 0) * Math.PI) / 180,
          hl: real.length / 2,
          hw: real.breadth / 2,
        };
      };
      const samples = result.tracks[actors[0]?.id ?? ""]?.length ?? 0;
      for (let i = 0; i < samples; i += 1) {
        for (let p = 0; p < actors.length; p += 1) {
          for (let q = p + 1; q < actors.length; q += 1) {
            const A = actors[p]!;
            const B = actors[q]!;
            const t = result.tracks[A.id]![i]!.t;
            // Not yet on the road (it comes on later), or one group.
            if ((A.enters ?? 0) > t || (B.enters ?? 0) > t) continue;
            if (A.group && A.group === B.group) continue;
            // Copies of one actor from a loop's cycles are never shown together.
            if (A.id.split("#")[0] === B.id.split("#")[0]) continue;
            const a = boxAt(A.id, i, A.kind);
            const b = boxAt(B.id, i, B.kind);
            if (!a || !b) continue;
            const d = depth(a, b);
            if (d > GIVE) {
              found.push({ run: bucket, a: A.id, b: B.id, t, depth: d });
            }
          }
        }
      }
      return result;
    });
    BAKE_LIST[bucket]!();
    setEngine(runRapier);
    // The deepest each pair went, for the message.
    const worst = new Map<string, Found>();
    for (const f of found) {
      const key = `${f.a}/${f.b}`;
      if ((worst.get(key)?.depth ?? 0) < f.depth) worst.set(key, f);
    }
    expect(
      [...worst.values()].map(
        (f) => `${f.a} into ${f.b} at ${f.t}s by ${f.depth.toFixed(2)} m`,
      ),
    ).toEqual([]);
  });
});
