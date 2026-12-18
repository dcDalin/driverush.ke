/**
 * Nothing drives through anything: every run a lesson can play is played
 * on the physics (headless, the same brains and bodies as a scene), and at
 * every step every pair of bodies, at their real size (as the 3D draws
 * them), must not overlap by more than a contact's give. A crash is two
 * bodies meeting, never one passing into the other.
 */
import { describe, expect, it } from "vitest";

import { runPlan } from "../../../../test/support/run-plan";
import { crossingPlan } from "../crossing-physics";
import { choosePlan, goLoopPlan, yourMovePlan } from "../dead-lights-physics";
import { GAPS } from "../following";
import { gapPlan } from "../following-physics";
import { junctionPlan, type JunctionPlay } from "../junction-physics";
import { AMBER_AT } from "../lights";
import { overtakePlan } from "../overtake-physics";
import { type ActorKind, KIND, METRE } from "../sim/drive";
import type { LiveRun, RunPlan } from "../sim/live-run";
import { STREET_SCENES } from "../street/scenes";
import {
  outcomesOf,
  predictScene,
  streetPlan,
  type StreetScene,
  tapRun,
} from "../street/street";
import { amberRun, arriveRun, watchRun } from "../traffic-lights-physics";

/** How deep two bodies may press into each other at a contact (m). */
const GIVE = 0.3;

const both = [true, false] as const;

/** Every run a lesson can play, by the scene that plays it. */
const PLAYS: Record<string, () => RunPlan[]> = {
  ...Object.fromEntries(
    (Object.entries(STREET_SCENES) as [string, StreetScene][]).map(
      ([name, scene]) => [
        `street-${name}`,
        () => {
          const led = predictScene(name, scene).scene;
          return [
            ...outcomesOf(scene).map((o) => streetPlan(scene, o)),
            ...outcomesOf(led).map((o) => streetPlan(led, o)),
            ...(scene.hazard ? [tapRun(name, scene).plan] : []),
          ];
        },
      ],
    ),
  ),
  junction: () =>
    (
      ["roll", "stop", "slow", "join", "wait", "still", "lurch"] as const
    ).flatMap((play: JunctionPlay) =>
      both.flatMap((boda) =>
        both.map((traffic) => junctionPlan(play, { boda, traffic })),
      ),
    ),
  overtake: () =>
    (["overtake", "wait"] as const).flatMap((outcome) =>
      both.flatMap((broken) =>
        both.map((oncoming) => overtakePlan(outcome, { broken, oncoming })),
      ),
    ),
  crossing: () =>
    (["stop", "through", "on"] as const).map((o) => crossingPlan(o)),
  "dead-lights": () => [
    ...(["busy", "quiet"] as const).flatMap((set) =>
      ([null, "through", "stop"] as const).map((o) => choosePlan(set, o)),
    ),
    goLoopPlan(),
    ...(["waiting", "wrong", "done"] as const).map((m) => yourMovePlan(m)),
  ],
  "traffic-lights": () =>
    (Object.keys(AMBER_AT) as (keyof typeof AMBER_AT)[])
      .flatMap((d) => [arriveRun(d), amberRun(d, "brake"), amberRun(d, "go")])
      .concat([watchRun("green"), watchRun("amber")])
      .flatMap((r) => (r.plan ? [r.plan] : [])),
  following: () =>
    (["dry", "wet"] as const).flatMap((surface) =>
      GAPS.map((gap) => gapPlan(gap, surface)),
    ),
};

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

type Found = { a: string; b: string; t: number; depth: number };

function overlaps(run: LiveRun): Found[] {
  const found: Found[] = [];
  const M = run.input.metre ?? METRE;
  const actors = run.input.actors;
  const boxAt = (id: string, i: number, kind: ActorKind): Box | null => {
    const k = run.tracks[id]?.[i];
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
  const samples = run.tracks[actors[0]?.id ?? ""]?.length ?? 0;
  for (let i = 0; i < samples; i += 1) {
    for (let p = 0; p < actors.length; p += 1) {
      for (let q = p + 1; q < actors.length; q += 1) {
        const A = actors[p]!;
        const B = actors[q]!;
        const t = run.tracks[A.id]![i]!.t;
        // Not yet on the road (it comes on later), or one group.
        if ((A.enters ?? 0) > t || (B.enters ?? 0) > t) continue;
        if (A.group && A.group === B.group) continue;
        // Copies of one actor from a loop's cycles are never shown together.
        if (A.id.split("#")[0] === B.id.split("#")[0]) continue;
        const a = boxAt(A.id, i, A.kind);
        const b = boxAt(B.id, i, B.kind);
        if (!a || !b) continue;
        const d = depth(a, b);
        if (d > GIVE) found.push({ a: A.id, b: B.id, t, depth: d });
      }
    }
  }
  return found;
}

describe("nothing drives through anything", () => {
  it.each(Object.keys(PLAYS))("%s", async (scene) => {
    const found: Found[] = [];
    for (const plan of PLAYS[scene]!()) {
      found.push(...overlaps(await runPlan(plan)));
    }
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
