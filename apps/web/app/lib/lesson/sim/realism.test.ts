/**
 * How real the scenes' driving looks, measured on every run the theory
 * scenes play (owner, 2026-12-05: "realism is our moat"). A car drives the
 * way a car can: it goes where its nose points (no crabbing sideways), its
 * front wheels turn the way it turns and no faster than a driver turns
 * them, they stay steady on a straight, and they roll the way it goes.
 */
import { describe, expect, it } from "vitest";

import { runPlan } from "../../../../test/support/run-plan";
import { crossingPlan } from "../crossing-physics";
import { choosePlan, goLoopPlan, yourMovePlan } from "../dead-lights-physics";
import { gapPlan } from "../following-physics";
import { junctionPlan } from "../junction-physics";
import { overtakePlan } from "../overtake-physics";
import { STREET_SCENES } from "../street/scenes";
import { outcomesOf, streetPlan, type StreetScene } from "../street/street";
import { KIND, POSE_STRIDE } from "./drive";
import type { LiveRun, RunPlan } from "./live-run";

type Named = [string, () => RunPlan];

const plans: Named[] = [
  ...Object.entries(STREET_SCENES as Record<string, StreetScene>).flatMap(
    ([name, scene]) =>
      outcomesOf(scene).map((o): Named => [
        `street ${name} ${o ?? "story"}`,
        () => streetPlan(scene, o),
      ]),
  ),
  ...(["roll", "stop", "slow", "join", "wait", "still", "lurch"] as const).map(
    (p): Named => [
      `junction ${p}`,
      () => junctionPlan(p, { boda: true, traffic: true }),
    ],
  ),
  ...(["stop", "through", "on"] as const).map((o): Named => [
    `crossing ${o}`,
    () => crossingPlan(o),
  ]),
  ...(["overtake", "wait"] as const).flatMap((o) =>
    [true, false].map((broken): Named => [
      `overtake ${o} ${broken ? "broken" : "solid"}`,
      () => overtakePlan(o, { broken, oncoming: true }),
    ]),
  ),
  ...(["busy", "quiet"] as const).flatMap((set) =>
    ([null, "through", "stop"] as const).map((o): Named => [
      `lights ${set} ${o ?? "story"}`,
      () => choosePlan(set, o),
    ]),
  ),
  ["lights go loop", () => goLoopPlan()],
  ...(["waiting", "wrong", "done"] as const).map((m): Named => [
    `lights move ${m}`,
    () => yourMovePlan(m),
  ]),
  ...(["dry", "wet"] as const).map((s): Named => [
    `following ${s}`,
    () => gapPlan(2, s),
  ]),
];

export type Realism = {
  /** Worst angle between where it goes and where its nose points (deg). */
  slip: number;
  /** Fastest the front wheels were turned (rad/s), over a tenth of a second. */
  steerRate: number;
  /** Seconds the wheels pointed against the way the car was turning. */
  against: number;
  /** Steering reversals a second while driving straight on. */
  wobble: number;
  /** Seconds the wheels rolled against the way the car went. */
  backRoll: number;
};

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** One vehicle's realism over its run (only while moving). */
export function realismOf(
  run: LiveRun,
  id: string,
  wheelbase: number,
): Realism {
  const track = run.tracks[id]!;
  const pose = run.poses[id]!;
  const M = run.metre;
  const out: Realism = {
    slip: 0,
    steerRate: 0,
    against: 0,
    wobble: 0,
    backRoll: 0,
  };
  const W = 6; // a tenth of a second
  let flips = 0;
  let straight = 0;
  let lastSign = 0;
  for (let i = W; i < track.length - W; i += 1) {
    const a = track[i - W]!;
    const b = track[i + W]!;
    const dt = b.t - a.t;
    if (dt <= 0) continue;
    // The rear axle's velocity: the point a turning car swings about, which
    // never slips sideways while the tyres grip (the middle of the car does,
    // by the geometry of the turn).
    const back = (k: { x: number; y: number; r?: number }) => {
      const h = ((k.r ?? 0) * Math.PI) / 180;
      return {
        x: k.x / M - (Math.cos(h) * wheelbase) / 2,
        y: k.y / M - (Math.sin(h) * wheelbase) / 2,
      };
    };
    const ra = back(a);
    const rb = back(b);
    const vx = (rb.x - ra.x) / dt;
    const vy = (rb.y - ra.y) / dt;
    const speed = Math.hypot(vx, vy);
    const k = track[i]!;
    const heading = ((k.r ?? 0) * Math.PI) / 180;
    const fwd = vx * Math.cos(heading) + vy * Math.sin(heading);
    const steer = pose[i * POSE_STRIDE + 4] ?? 0;
    const steerA = pose[(i - W) * POSE_STRIDE + 4] ?? 0;
    const steerB = pose[(i + W) * POSE_STRIDE + 4] ?? 0;
    const step = 1 / 60;
    if (speed > 2) {
      const travel = Math.atan2(vy, vx);
      // Going backwards, it goes where its tail points.
      const off = Math.abs(wrap(travel - heading - (fwd < 0 ? Math.PI : 0)));
      out.slip = Math.max(out.slip, (off * 180) / Math.PI);
    }
    out.steerRate = Math.max(out.steerRate, Math.abs(steerB - steerA) / dt);
    if (speed > 1.5) {
      const ha = ((a.r ?? 0) * Math.PI) / 180;
      const hb = ((b.r ?? 0) * Math.PI) / 180;
      const yaw = wrap(hb - ha) / dt;
      const sign = Math.sign(fwd);
      if (Math.abs(yaw) > 0.08 && Math.abs(steer) > 0.02) {
        if (Math.sign(steer) * sign !== Math.sign(yaw)) out.against += step;
      }
      if (Math.abs(yaw) < 0.02) {
        straight += step;
        // Under 2° either way the wheels read as straight.
        const s = Math.abs(steer) > 0.035 ? Math.sign(steer) : 0;
        if (s !== 0 && lastSign !== 0 && s !== lastSign) flips += 1;
        if (s !== 0) lastSign = s;
      }
      const spinA = pose[(i - W) * POSE_STRIDE + 3] ?? 0;
      const spinB = pose[(i + W) * POSE_STRIDE + 3] ?? 0;
      if (
        Math.abs(spinB - spinA) > 0.05 &&
        Math.sign(spinB - spinA) !== Math.sign(fwd)
      ) {
        out.backRoll += step;
      }
    }
  }
  out.wobble = straight > 1 ? flips / straight : 0;
  return out;
}

const vehicles = (run: LiveRun) =>
  run.input.actors.filter(
    (a) => a.kind !== "walker" && a.kind !== "crate" && KIND[a.kind],
  );

describe("the scenes drive like real cars", () => {
  it.each(plans)("%s", async (_name, plan) => {
    const run = await runPlan(plan());
    for (const actor of vehicles(run)) {
      // A crash ends realism: the wreck slides.
      const crashed = run.crashes.some(
        (c) => c.a === actor.id || c.b === actor.id,
      );
      if (crashed) continue;
      const r = realismOf(
        run,
        actor.id,
        KIND[actor.kind].wheelbase * (run.input.size ?? 1),
      );
      if (process.env.REALISM) {
        console.log(
          `${_name} ${actor.id}: slip ${r.slip.toFixed(1)}°, steer ${r.steerRate.toFixed(2)} rad/s, against ${r.against.toFixed(2)} s, wobble ${r.wobble.toFixed(2)}/s, backRoll ${r.backRoll.toFixed(2)} s`,
        );
      }
      expect.soft(r.slip, `${actor.id} slides sideways`).toBeLessThan(6);
      expect
        .soft(r.steerRate, `${actor.id} flicks its wheels`)
        .toBeLessThan(1.6);
      expect.soft(r.against, `${actor.id} steers against its turn`).toBe(0);
      expect
        .soft(r.wobble, `${actor.id} wobbles on a straight`)
        .toBeLessThan(0.5);
      expect.soft(r.backRoll, `${actor.id} rolls its wheels backwards`).toBe(0);
    }
  });
});
