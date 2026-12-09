/**
 * One physics step of a scene's traffic, around Rapier's own step: the same
 * three calls whether the bodies are `<RigidBody>`s in a scene
 * (`world3d/sim-world.tsx`, in `useBeforePhysicsStep` /
 * `useAfterPhysicsStep` / `onCollisionEnter`) or raw bodies in a test
 * (`headless.ts`).
 */
import {
  type Body,
  contact,
  driveAll,
  type Driver,
  edgeGap,
  footprintOf,
  type Sample,
  sampleOf,
  settleAll,
  speedOf,
  type Traffic,
} from "./brains";
import type { LiveRun } from "./live-run";

/** Before the world steps from `t`: everyone's controls. */
export function beforeStep(traffic: Traffic, t: number) {
  driveAll(traffic, t);
}

const samples = new Map<string, Sample>();
/** Each driver's sample, written afresh every step (`record` copies it). */
const scratch = new WeakMap<Driver, Sample & { pose: number[] }>();

function scratchOf(d: Driver) {
  let sample = scratch.get(d);
  if (!sample) {
    sample = { key: { t: 0, x: 0, y: 0 }, pose: [] };
    scratch.set(d, sample);
  }
  return sample;
}

/** After the world stepped to `t`: the bodies settle and the run is written. */
export function afterStep(traffic: Traffic, run: LiveRun, t: number) {
  settleAll(traffic);
  samples.clear();
  for (const d of traffic.drivers) {
    samples.set(d.spec.id, sampleOf(d, t, traffic.metre, scratchOf(d)));
    if (d.hardest.brake > 0) run.braked(d.spec.id, d.hardest);
    run.speed(d.spec.id, speedOf(d));
  }
  for (const [ia, ib] of run.input.watch ?? []) {
    const a = driverOf(traffic, ia);
    const b = driverOf(traffic, ib);
    if (!a || !b || !a.entered || !b.entered) continue;
    run.gap(ia, ib, edgeGap(footprintOf(a), footprintOf(b)), t);
  }
  run.record(t, samples);
}

/** Two bodies met at `t`: a crash if they met faster than a nudge. */
export function collided(
  traffic: Traffic,
  run: LiveRun,
  a: Body,
  b: Body,
  t: number,
) {
  const da = bodyDriver(traffic, a);
  const db = bodyDriver(traffic, b);
  if (!da || !db || da === db) return;
  const crash = contact(da, db, t);
  if (crash) run.crash(crash);
}

function driverOf(traffic: Traffic, id: string): Driver | undefined {
  return traffic.drivers.find((d) => d.spec.id === id);
}

function bodyDriver(traffic: Traffic, body: Body): Driver | undefined {
  return traffic.drivers.find((d) => d.body.handle === body.handle);
}
