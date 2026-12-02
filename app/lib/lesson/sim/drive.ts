/**
 * The theory scenes' traffic, driven by physics (planck.js, a port of
 * Box2D) instead of drawn by hand. Every vehicle is a body with its real
 * size and mass on the flat (the road is flat, so the world is 2D; the
 * stage shows it in 2.5D). Each step:
 *
 *  - a driver steers along their path with pure pursuit (aim at a point a
 *    little ahead; the wheelbase and the steering lock give the turning
 *    circle), so a car takes a corner on an arc, not a sharp angle;
 *  - a driver chooses how hard to accelerate or brake with the Intelligent
 *    Driver Model (Treiber, 2000): ease up to their speed, keep a safe gap
 *    to whatever is in front (found by casting rays ahead, so a car
 *    crossing their lane counts), and stop smoothly at a line. They act on
 *    what they saw a reaction time ago;
 *  - braking is limited by the tyres' grip, and the tyres hold the car to
 *    its heading only as hard as grip allows: past that it skids;
 *  - a collision is felt by the engine (momentum, spin, a little bounce),
 *    and a car that crashed stops driving and slides to rest.
 *
 * It runs at a fixed step and writes each actor's track (`use-tracks.ts`),
 * so a scene plays the physics on the compositor like any other track and
 * the same inputs always give the same picture. What a task is judged on
 * stays in the task's own numbers; the physics only decides how it looks
 * when it happens, and reports what happened (a crash, how close it came).
 *
 * Units: the scenes' own, on the flat (a saloon is 39 long); inside, metres
 * and seconds.
 */
import type { Body, Fixture } from "planck";
import { Box, Vec2, World } from "planck";

import type { Key, Track } from "~/components/lesson/custom/use-tracks";

import { type Path, pathAt, pathOf, projectOnto } from "./path";

/** Scene units in a metre: a 3.94 m saloon is 39 units. */
export const METRE = 9.9;
const G = 9.81;

/*
 * A scene drawn to its own scale (`simulate`'s `metre` and `size`): scene
 * units per metre, and how much bigger than life its vehicles are drawn.
 * Set for one run (a run is synchronous), back to the defaults after.
 */
let M = METRE;

/** Rolling drag (the bodies' linear damping, per second). */
const ROLLING_DRAG = 0.05;
let SIZE = 1;

/** A kind's size as this run draws it (mass and handling stay real). */
function dims(kind: ActorKind) {
  const k = KIND[kind];
  return {
    ...k,
    length: k.length * SIZE,
    breadth: k.breadth * SIZE,
    wheelbase: k.wheelbase * SIZE,
  };
}

export type ActorKind =
  "car" | "matatu" | "lorry" | "boda" | "walker" | "crate";

/** Size (m), mass (kg) and how each kind drives. */
const KIND: Record<
  ActorKind,
  {
    length: number;
    breadth: number;
    mass: number;
    wheelbase: number;
    /** Comfortable acceleration and braking (m/s²). */
    accel: number;
    brake: number;
  }
> = {
  car: {
    length: 3.94,
    breadth: 1.8,
    mass: 1300,
    wheelbase: 2.6,
    accel: 2.4,
    brake: 3,
  },
  matatu: {
    length: 5,
    breadth: 2.05,
    mass: 2600,
    wheelbase: 3,
    accel: 1.7,
    brake: 2.6,
  },
  lorry: {
    length: 6.7,
    breadth: 2.3,
    mass: 8000,
    wheelbase: 4.2,
    accel: 1,
    brake: 2.2,
  },
  boda: {
    length: 2,
    breadth: 0.8,
    mass: 260,
    wheelbase: 1.35,
    accel: 3,
    brake: 3.5,
  },
  /** Something that fell on the road: it does not drive, but it can be hit. */
  crate: {
    length: 0.8,
    breadth: 0.8,
    mass: 40,
    wheelbase: 0.5,
    accel: 0,
    brake: 0,
  },
  walker: {
    length: 0.5,
    breadth: 0.5,
    mass: 70,
    wheelbase: 0.3,
    accel: 1.5,
    brake: 2,
  },
};

/** A kind's real size (m): what it hides behind it, for a sight line. */
export function kindSize(kind: ActorKind): { length: number; breadth: number } {
  const { length, breadth } = KIND[kind];
  return { length, breadth };
}

export type Stop = {
  /** Distance along the path (units) the front comes to rest at. */
  at: number;
  /** Seconds to wait there once stopped (Infinity: stays). */
  hold: number;
  /**
   * How hard it brakes for this line (m/s²): left out, a comfortable rate.
   * A driver who sees the line late leaves it late and brakes hard.
   */
  rate?: number;
  /**
   * Seconds into the run the line starts to ask for a stop (a light
   * turning amber); the driver brakes for it a reaction time later.
   * Left out: seen from the start, and planned for with no delay.
   */
  after?: number;
  /**
   * Seconds into the run it may go again, once stopped (a turn at a
   * junction, as a scene's rules say), however long it has waited.
   * Used instead of `hold`.
   */
  until?: number;
};

export type Actor = {
  id: string;
  kind: ActorKind;
  /** Points on the flat (units) the path runs through, in order. */
  path: readonly { x: number; y: number }[];
  /** How far along the path its middle starts (units). */
  from?: number;
  /** Starting and wanted speed, m/s. */
  speed?: number;
  cruise: number;
  /** Seconds before it sets off (it stands still till then). */
  waitFor?: number;
  /** From `t` seconds on, it wants this speed instead (m/s): it puts its foot down. */
  then?: { t: number; cruise: number };
  stops?: readonly Stop[];
  /** Brakes for what is in front of it. A driver who is not looking does not. */
  looks?: boolean;
  /**
   * Where it looks: straight past its nose (left out), or along the road it
   * is about to take (`"path"`), as a driver taking a corner does: a car
   * parked beside the corner is then not in the way.
   */
  sees?: "ahead" | "path";
  /**
   * Seconds into the run it comes onto the road (where `from` puts it, at
   * `speed`); till then it is not there for anything to hit or see. For
   * traffic that joins a scene from off the slab on a timetable.
   */
  enters?: number;
  /** Seconds between seeing and acting. */
  reaction?: number;
  /**
   * Seconds into the run it starts to look and react (a scene led in with
   * calm driving first): till then it holds its speed, and its reaction
   * time counts from here, as if the run began now.
   */
  wakes?: number;
  /** The time gap it keeps to the one in front (s); a driver tucked in close keeps less. */
  headway?: number;
  /** Tyre grip (dry tar about 0.8, wet 0.5). */
  grip?: number;
  /**
   * An emergency stop: from `t` seconds the driver brakes at exactly
   * `decel` m/s² (or the tyres' limit, if less) until stopped, whatever
   * else is going on, as a stopping-distance model assumes.
   */
  brakeAt?: { t: number; decel: number };
  /**
   * Actors with the same group never touch each other (a crate and the
   * lorry it just fell off); they still meet everyone else.
   */
  group?: number;
};

export type Crash = { t: number; a: string; b: string; speed: number };

export type SimResult = {
  tracks: Record<string, Track>;
  crashes: Crash[];
  /** The closest any two watched actors came, edge to edge (m), and when. */
  closest: { a: string; b: string; gap: number; t: number } | null;
  /** Each actor's speed at the end (m/s). */
  speeds: Record<string, number>;
  /** The hardest each actor braked (m/s², positive), and when. */
  hardest: Record<string, { brake: number; t: number }>;
};

type Driver = {
  spec: Actor;
  body: Body;
  path: Path;
  /** Distance of the middle along the path (units), kept by projection. */
  s: number;
  stops: Stop[];
  heldSince: number | null;
  crashed: boolean;
  /** What the driver wanted to do, by step, for the reaction delay. */
  wants: number[];
  hardest: { brake: number; t: number };
};

const STEP = 1 / 60;
const SAMPLE = 1 / 30;
const SAMPLE_EVERY = Math.round(SAMPLE / STEP);

const round2 = (n: number) => {
  const r = Math.round(n * 100) / 100;
  return Object.is(r, -0) ? 0 : r;
};

export function simulate({
  actors,
  seconds,
  watch,
  metre = METRE,
  size = 1,
}: {
  actors: readonly Actor[];
  seconds: number;
  /** Pairs to measure how close they came. */
  watch?: readonly [string, string][];
  /** Scene units per metre, for a scene drawn to its own scale. */
  metre?: number;
  /** How much bigger than life the scene draws its vehicles. */
  size?: number;
}): SimResult {
  M = metre;
  SIZE = size;
  try {
    return run({ actors, seconds, watch });
  } finally {
    M = METRE;
    SIZE = 1;
  }
}

function run({
  actors,
  seconds,
  watch,
}: {
  actors: readonly Actor[];
  seconds: number;
  /** Pairs to measure how close they came. */
  watch?: readonly [string, string][];
}): SimResult {
  const world = new World({ gravity: Vec2(0, 0) });
  const drivers: Driver[] = [];
  const byFixture = new Map<Fixture, Driver>();

  for (const spec of actors) {
    const kind = dims(spec.kind);
    const path = pathOf(spec.path);
    const s = spec.from ?? 0;
    const at = pathAt(path, s);
    const body = world.createBody({
      type: spec.kind === "walker" ? "kinematic" : "dynamic",
      position: Vec2(at.x / M, at.y / M),
      angle: at.angle,
      bullet: true,
      angularDamping: 2,
      // A crate tumbles to rest; a vehicle rolls.
      linearDamping: spec.kind === "crate" ? 1.5 : ROLLING_DRAG,
      active: !(spec.enters !== undefined && spec.enters > 0),
    });
    const fixture = body.createFixture({
      shape: new Box(kind.length / 2, kind.breadth / 2),
      density: kind.mass / (kind.length * kind.breadth),
      friction: 0.6,
      restitution: 0.15,
      filterGroupIndex: spec.group ? -spec.group : 0,
      // Someone on foot is felt (a crash) but cannot shove a car.
      isSensor: spec.kind === "walker",
    });
    const v = spec.speed ?? 0;
    body.setLinearVelocity(
      Vec2(Math.cos(at.angle) * v, Math.sin(at.angle) * v),
    );
    const driver: Driver = {
      spec,
      body,
      path,
      s,
      stops: [...(spec.stops ?? [])].sort((p, q) => p.at - q.at),
      heldSince: null,
      crashed: false,
      wants: [],
      hardest: { brake: 0, t: 0 },
    };
    drivers.push(driver);
    byFixture.set(fixture, driver);
  }

  const crashes: Crash[] = [];
  let now = 0;
  world.on("begin-contact", (contact) => {
    const a = byFixture.get(contact.getFixtureA());
    const b = byFixture.get(contact.getFixtureB());
    if (!a || !b) return;
    const va = a.body.getLinearVelocity();
    const vb = b.body.getLinearVelocity();
    const speed = Math.hypot(va.x - vb.x, va.y - vb.y);
    if (speed < 0.3) return;
    crashes.push({
      t: round2(now),
      a: a.spec.id,
      b: b.spec.id,
      speed: round2(speed),
    });
    for (const d of [a, b]) {
      if (d.spec.kind !== "walker") d.crashed = true;
    }
  });

  const tracks: Record<string, Key[]> = {};
  for (const d of drivers) tracks[d.spec.id] = [];
  let closest: SimResult["closest"] = null;
  const steps = Math.ceil(seconds / STEP);

  for (let i = 0; i <= steps; i += 1) {
    now = i * STEP;
    // Every other step (SAMPLE is two STEPs), and the last: counted in
    // whole steps, so no sample is lost to rounding.
    if (i % SAMPLE_EVERY === 0 || i === steps) {
      record(drivers, tracks, now);
      closest = measure(drivers, watch, now, closest);
    }
    if (i === steps) break;
    for (const d of drivers) drive(d, drivers, world, now);
    world.step(STEP, 8, 3);
  }

  const speeds: Record<string, number> = {};
  const hardest: SimResult["hardest"] = {};
  for (const d of drivers) {
    const v = d.body.getLinearVelocity();
    speeds[d.spec.id] = round2(Math.hypot(v.x, v.y));
    hardest[d.spec.id] = d.hardest;
  }
  return { tracks, crashes, closest, speeds, hardest };
}

function record(
  drivers: readonly Driver[],
  tracks: Record<string, Key[]>,
  t: number,
) {
  for (const d of drivers) {
    const p = d.body.getPosition();
    const list = tracks[d.spec.id]!;
    const deg = (d.body.getAngle() * 180) / Math.PI;
    list.push({
      t: round2(t),
      x: round2(p.x * M),
      y: round2(p.y * M),
      r: round2(deg),
    });
  }
}

/** One driver's controls for one step. */
function drive(d: Driver, all: readonly Driver[], world: World, t: number) {
  if (d.spec.kind === "crate") return;
  if (!d.body.isActive()) {
    if (t < (d.spec.enters ?? 0)) return;
    d.body.setActive(true);
  }
  const kind = dims(d.spec.kind);
  const body = d.body;
  const pos = body.getPosition();
  const angle = body.getAngle();
  const fwd = Vec2(Math.cos(angle), Math.sin(angle));
  const vel = body.getLinearVelocity();
  const v = vel.x * fwd.x + vel.y * fwd.y;
  const grip = d.spec.grip ?? 0.8;
  const mass = body.getMass();

  // Where it is along its path (someone on foot keeps count of their steps:
  // a path that doubles back would fool a projection).
  if (d.spec.kind !== "walker") {
    d.s = projectOnto(d.path, pos.x * M, pos.y * M, d.s);
  }

  if (d.crashed) {
    // Wheels locked or wrecked: friction slides it to rest.
    const speed = Math.hypot(vel.x, vel.y);
    if (speed > 0) {
      const most = grip * 0.7 * G * STEP * mass;
      const take = Math.min(most, speed * mass);
      body.applyLinearImpulse(
        Vec2((-vel.x / speed) * take, (-vel.y / speed) * take),
        body.getWorldCenter(),
      );
    }
    body.setAngularVelocity(body.getAngularVelocity() * 0.96);
    return;
  }

  // Someone on foot walks their path at their pace, waiting where told.
  if (d.spec.kind === "walker") {
    const waiting = t < (d.spec.waitFor ?? 0) || holding(d, t, 0);
    const pace = waiting ? 0 : d.spec.cruise;
    const step = pace * M * STEP;
    const next = pathAt(d.path, d.s + step);
    body.setLinearVelocity(
      Vec2((next.x / M - pos.x) / STEP, (next.y / M - pos.y) / STEP),
    );
    if (step > 0) body.setAngle(next.angle);
    d.s += step;
    return;
  }

  // ---- how hard to go or stop: the Intelligent Driver Model ----
  const v0 =
    t < (d.spec.waitFor ?? 0)
      ? 0
      : d.spec.then && t >= d.spec.then.t
        ? d.spec.then.cruise
        : d.spec.cruise;
  const a = kind.accel;
  const b = kind.brake;
  let want = v0 <= 0.01 ? -b * 2 : a * (1 - Math.pow(Math.max(0, v) / v0, 4));
  const gapTo = (gap: number, closing: number, s0: number) => {
    const sStar =
      s0 +
      Math.max(
        0,
        v * (d.spec.headway ?? 1.2) + (v * closing) / (2 * Math.sqrt(a * b)),
      );
    return -a * Math.pow(sStar / Math.max(gap, 0.05), 2);
  };
  // A line to stop at: seen from far off, so no reaction time; brake so
  // as to come to rest on it at a steady, comfortable rate (as a driver
  // judges it), then hold the brakes. One overrun still stops.
  const front = d.s + (kind.length / 2) * M;
  const stop = d.stops[0];
  let atLine = Infinity;
  // A line that asks only from a moment (a light changing) is acted on a
  // reaction time after that moment.
  const seenLine =
    stop !== undefined &&
    (stop.after === undefined || t >= stop.after + (d.spec.reaction ?? 0.7));
  if (stop && seenLine) {
    if (holding(d, t, v)) {
      atLine = -b * 2;
    } else {
      const gap = Math.max(0, (stop.at - front) / M - 0.1);
      const allowed = Math.sqrt(2 * (stop.rate ?? 0.8 * b) * gap);
      atLine = Math.min(a, (allowed - v) * 4);
    }
  }
  // Whatever is in front: rays from the nose, ahead and to each side.
  if (d.spec.looks !== false) {
    const seen = look(d, world, all, fwd, kind, v);
    if (seen) want = Math.min(want, a + gapTo(seen.gap, v - seen.speed, 1.2));
  }
  // It acts on what it decided a reaction time ago (and nothing before it
  // wakes: it just holds its speed).
  const awake = t >= (d.spec.wakes ?? 0);
  if (awake) d.wants.push(want);
  const lag = Math.round((d.spec.reaction ?? 0.7) / STEP);
  const act = Math.min(
    atLine,
    awake && d.wants.length > lag ? d.wants[d.wants.length - 1 - lag]! : 0,
  );
  // The tyres limit both: an engine's pull, and the hardest stop.
  let accel = Math.max(-grip * G, Math.min(kind.accel, act));
  const emergency = d.spec.brakeAt;
  if (emergency && t >= emergency.t) {
    accel = -Math.min(emergency.decel, grip * G);
  }
  if (-accel > d.hardest.brake && v > 0.5) {
    d.hardest = { brake: round2(-accel), t: round2(t) };
  }
  if (v <= 0.02 && accel < 0) {
    // Brakes hold a stopped car; they do not push it back.
    body.setLinearVelocity(Vec2(0, 0));
    accel = 0;
  }
  if (accel < 0 && v + accel * STEP < 0) {
    // This step's braking would stop it: it stops.
    body.setLinearVelocity(Vec2(0, 0));
    accel = 0;
  }
  // While driving (not braking), the engine also holds the speed against
  // the rolling drag (the body's damping), so a driver at their speed
  // stays at it; in an emergency stop the drag is part of the stated rate.
  if (v > 0.02 && (accel >= 0 || (emergency && t >= emergency.t))) {
    accel += ROLLING_DRAG * v;
  }
  if (accel !== 0) {
    body.applyForceToCenter(Vec2(fwd.x * accel * mass, fwd.y * accel * mass));
  }

  // ---- steering: pure pursuit to a point ahead on the path ----
  const lookAhead = Math.max(3.2, Math.abs(v) * 1.1) * M;
  const target = pathAt(d.path, d.s + lookAhead);
  const tx = target.x / M - pos.x;
  const ty = target.y / M - pos.y;
  const alpha = Math.atan2(ty, tx) - angle;
  const sinA = Math.sin(Math.atan2(Math.sin(alpha), Math.cos(alpha)));
  const ld = Math.hypot(tx, ty) || 1;
  const lock = 0.6;
  const steer = Math.max(
    -lock,
    Math.min(lock, Math.atan((2 * kind.wheelbase * sinA) / ld)),
  );
  body.setAngularVelocity((v * Math.tan(steer)) / kind.wheelbase);

  // ---- the tyres hold it to its heading, as far as grip allows ----
  const side = Vec2(-fwd.y, fwd.x);
  const vSide = vel.x * side.x + vel.y * side.y;
  const most = grip * G * STEP * mass;
  const fix = Math.max(-most, Math.min(most, -vSide * mass));
  body.applyLinearImpulse(
    Vec2(side.x * fix, side.y * fix),
    body.getWorldCenter(),
  );
}

/** Stopped at its line and waiting out the hold; true while it must stay. */
function holding(d: Driver, t: number, v: number): boolean {
  const stop = d.stops[0];
  if (!stop) return false;
  if (stop.after !== undefined && t < stop.after) return false;
  const kind = dims(d.spec.kind);
  const front = d.s + (kind.length / 2) * M;
  if (d.heldSince === null) {
    if (Math.abs(v) < 0.35 && stop.at - front < 0.4 * M) {
      d.heldSince = t;
      // The last of the roll: the brakes take it.
      if (d.spec.kind !== "walker") d.body.setLinearVelocity(Vec2(0, 0));
    } else {
      return false;
    }
  }
  if (stop.until !== undefined ? t < stop.until : t - d.heldSince < stop.hold) {
    return true;
  }
  d.stops.shift();
  d.heldSince = null;
  return false;
}

/** The nearest thing in the way, from rays cast ahead of the nose. */
function look(
  d: Driver,
  world: World,
  all: readonly Driver[],
  fwd: { x: number; y: number },
  kind: ReturnType<typeof dims>,
  v: number,
): { gap: number; speed: number } | null {
  const pos = d.body.getPosition();
  const reach = Math.max(14, v * 4);
  if (d.spec.sees === "path") return lookAlong(d, world, all, fwd, kind, reach);
  const side = { x: -fwd.y, y: fwd.x };
  let best: { gap: number; speed: number } | null = null;
  for (const offset of [-kind.breadth * 0.45, 0, kind.breadth * 0.45]) {
    const from = Vec2(
      pos.x + fwd.x * (kind.length / 2) + side.x * offset,
      pos.y + fwd.y * (kind.length / 2) + side.y * offset,
    );
    const to = Vec2(from.x + fwd.x * reach, from.y + fwd.y * reach);
    world.rayCast(from, to, (fixture, _point, _normal, fraction) => {
      const other = all.find((o) => o.body === fixture.getBody());
      if (!other || other === d) return -1;
      const gap = fraction * reach;
      if (!best || gap < best.gap) {
        const ov = other.body.getLinearVelocity();
        best = { gap, speed: ov.x * fwd.x + ov.y * fwd.y };
      }
      return fraction;
    });
  }
  return best;
}

/**
 * The nearest thing on the road it is about to take: rays laid along its
 * path ahead, a step at a time, down its middle and both its sides.
 */
function lookAlong(
  d: Driver,
  world: World,
  all: readonly Driver[],
  fwd: { x: number; y: number },
  kind: ReturnType<typeof dims>,
  reach: number,
): { gap: number; speed: number } | null {
  const STEP_M = 1.5;
  const nose = d.s + (kind.length / 2) * M;
  let best: { gap: number; speed: number } | null = null;
  for (const offset of [-kind.breadth * 0.45, 0, kind.breadth * 0.45]) {
    let travelled = 0;
    let prev = pathAt(d.path, nose);
    // Each side walks on until it finds something nearer than found so far.
    // (`best` is set in the ray's callback, which narrowing does not see.)
    const found = () => best as { gap: number } | null;
    while (travelled < Math.min(reach, found()?.gap ?? reach)) {
      const next = pathAt(d.path, nose + (travelled + STEP_M) * M);
      const side = (p: { x: number; y: number; angle: number }) =>
        Vec2(
          p.x / M - Math.sin(p.angle) * offset,
          p.y / M + Math.cos(p.angle) * offset,
        );
      const from = side(prev);
      const to = side(next);
      const here = travelled;
      world.rayCast(from, to, (fixture, _point, _normal, fraction) => {
        const other = all.find((o) => o.body === fixture.getBody());
        if (!other || other === d) return -1;
        const gap = here + fraction * STEP_M;
        if (!best || gap < best.gap) {
          const ov = other.body.getLinearVelocity();
          best = { gap, speed: ov.x * fwd.x + ov.y * fwd.y };
        }
        return fraction;
      });
      travelled += STEP_M;
      prev = next;
    }
  }
  return best;
}

/** Edge-to-edge gap between watched pairs (bounding circles, close enough). */
function measure(
  drivers: readonly Driver[],
  watch: readonly [string, string][] | undefined,
  t: number,
  closest: SimResult["closest"],
): SimResult["closest"] {
  if (!watch) return closest;
  let out = closest;
  for (const [ia, ib] of watch) {
    const a = drivers.find((d) => d.spec.id === ia);
    const b = drivers.find((d) => d.spec.id === ib);
    if (!a || !b) continue;
    const gap = edgeGap(a, b);
    if (!out || gap < out.gap) {
      out = { a: ia, b: ib, gap: round2(gap), t: round2(t) };
    }
  }
  return out;
}

/** How far apart two bodies' outlines are (m), by their corners. */
function edgeGap(a: Driver, b: Driver): number {
  const ca = corners(a);
  const cb = corners(b);
  let best = Infinity;
  for (const p of ca) best = Math.min(best, pointToBox(p, b));
  for (const p of cb) best = Math.min(best, pointToBox(p, a));
  return Math.max(0, best);
}

function corners(d: Driver) {
  const k = dims(d.spec.kind);
  const p = d.body.getPosition();
  const ang = d.body.getAngle();
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  return [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ].map(([i, j]) => {
    const lx = (i! * k.length) / 2;
    const ly = (j! * k.breadth) / 2;
    return { x: p.x + lx * c - ly * s, y: p.y + lx * s + ly * c };
  });
}

function pointToBox(p: { x: number; y: number }, d: Driver) {
  const k = dims(d.spec.kind);
  const c = d.body.getPosition();
  const ang = d.body.getAngle();
  const dx = p.x - c.x;
  const dy = p.y - c.y;
  const lx = dx * Math.cos(ang) + dy * Math.sin(ang);
  const ly = -dx * Math.sin(ang) + dy * Math.cos(ang);
  const ox = Math.max(0, Math.abs(lx) - k.length / 2);
  const oy = Math.max(0, Math.abs(ly) - k.breadth / 2);
  return Math.hypot(ox, oy);
}
