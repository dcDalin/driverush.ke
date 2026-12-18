/**
 * The traffic's brains: how each road user in a theory scene drives, as
 * plain functions over Rapier's own bodies. The scenes run them live on a
 * phone inside `@react-three/rapier` (`world3d/sim-world.tsx`, every actor a
 * `<RigidBody>`); the tests and the authoring script run the very same
 * functions on a headless Rapier world (`headless.ts`). Nothing here knows
 * about React or three.js.
 *
 * Every vehicle is a rigid body on four ray-cast wheels with real
 * suspension (Rapier's `DynamicRayCastVehicleController`), so it dives when
 * it brakes, squats when it pulls away and slides when the tyres give up.
 * People on foot are kinematic (felt, never shoved); a crate is a loose box.
 * Each driver:
 *
 *  - steers along their path with pure pursuit (aim at a point a little
 *    ahead; the wheelbase and the steering lock give the turning circle);
 *  - chooses how hard to go or brake with the Intelligent Driver Model
 *    (Treiber, 2000): ease up to their speed, keep a safe gap to whatever is
 *    in front (found by rays cast ahead, `world.castRay`), stop smoothly at
 *    a line, and act on what they saw a reaction time ago;
 *  - brakes no harder than the tyres' grip allows, so a stopping distance is
 *    the one the lessons teach.
 *
 * Flat (scene) x, y map to the world's x, z; y is up. A heading θ on the
 * flat (x toward y) is a turn of -θ about the world's up axis.
 */
import type { RapierContext } from "@react-three/rapier";

import {
  type Actor,
  type ActorKind,
  BUMPER,
  type Crash,
  KIND,
  POSE_STRIDE,
  type Stop,
} from "./drive";
import { type Path, pathAt, pathOf, projectOnto } from "./path";
import type { Key } from "./track";

/** Rapier as `@react-three/rapier` loads it (one version for the scenes and the tests). */
export type Rapier = RapierContext["rapier"];
export type World = RapierContext["world"];
export type Body = InstanceType<Rapier["RigidBody"]>;
export type Collider = InstanceType<Rapier["Collider"]>;
export type Wheels = InstanceType<Rapier["DynamicRayCastVehicleController"]>;

const G = 9.81;
/** One physics step (the scenes' fixed 1/60 s). */
export const STEP = 1 / 60;
/** Rolling drag (linear damping, per second). */
const ROLLING_DRAG = 0.05;
/** Suspension: stiffness per unit of mass (Rapier multiplies by the mass). */
const SPRING = 30;
const REST = 0.25;
/** How far the springs sit compressed at rest. */
const SAG = G / (4 * SPRING);
/**
 * How fast a driver turns the front wheels (rad/s at the road): a brisk
 * hand over hand, about a turn and a half of the steering wheel a second.
 * No driver snaps from straight to full lock in a frame.
 */
export const STEER_RATE = 1.1;
/** Rays a driver looks along sit this high off the road (m). */
const EYE = 0.55;

const round2 = (n: number) => {
  const r = Math.round(n * 100) / 100;
  return Object.is(r, -0) ? 0 : r;
};
const round3 = (n: number) => {
  const r = Math.round(n * 1000) / 1000;
  return Object.is(r, -0) ? 0 : r;
};

export type Dims = {
  length: number;
  breadth: number;
  height: number;
  mass: number;
  wheelbase: number;
  wheel: number;
  accel: number;
  brake: number;
};

/** A kind's size and handling, drawn `size` times life (a scene's own scale). */
export function dimsOf(kind: ActorKind, size = 1): Dims {
  const k = KIND[kind];
  return {
    ...k,
    length: k.length * size,
    breadth: k.breadth * size,
    wheelbase: k.wheelbase * size,
  };
}

const isWheeled = (kind: ActorKind) => kind !== "walker" && kind !== "crate";

/**
 * How one actor's body is made: where it starts, its box, its mass and the
 * way it is felt. The same numbers make a `<RigidBody>` in a scene and a
 * raw body in a test.
 */
export type BodyPlan = {
  id: string;
  type: "dynamic" | "kinematicPosition";
  /** Where its middle starts (m), and its heading on the flat (radians). */
  position: [number, number, number];
  heading: number;
  /** Its turn about the world's up axis (radians): -heading. */
  yaw: number;
  velocity: [number, number, number];
  linearDamping: number;
  angularDamping: number;
  /** Half its length, height and breadth (m): a cuboid collider. */
  half: [number, number, number];
  mass: number;
  /** Where its weight sits, below its middle for a vehicle (m). */
  centreOfMass: { x: number; y: number; z: number };
  inertia: { x: number; y: number; z: number };
  friction: number;
  restitution: number;
  /** Rapier's packed collision groups (membership << 16 | filter). */
  groups: number;
  wheeled: boolean;
  /** Seconds into the run it comes onto the road (0: from the start). */
  enters: number;
};

/**
 * Groups that never touch (a crate and the lorry it just fell off): a group
 * is one membership bit and filters out only that bit; everyone else is bit
 * 0 and meets all.
 */
export function groupsOf(group: number | undefined): number {
  if (!group) return (0x0001 << 16) | 0xffff;
  const bit = 1 << Math.min(15, Math.max(1, group));
  return (bit << 16) | (0xffff & ~bit);
}

export function bodyPlan(spec: Actor, metre: number, size = 1): BodyPlan {
  const dims = dimsOf(spec.kind, size);
  const wheeled = isWheeled(spec.kind);
  const crate = spec.kind === "crate";
  const at = pathAt(pathOf(spec.path), spec.from ?? 0);
  // A vehicle's box runs from bumper height to its roof; its wheels hang
  // from where the springs meet the body.
  const bottom = wheeled ? BUMPER : 0;
  const hh = Math.max(0.2, (dims.height - bottom) / 2);
  const v = spec.speed ?? 0;
  const L = dims.length;
  const B = dims.breadth;
  const H = hh * 2;
  const m = dims.mass;
  return {
    id: spec.id,
    type: spec.kind === "walker" ? "kinematicPosition" : "dynamic",
    position: [at.x / metre, bottom + hh, at.y / metre],
    heading: at.angle,
    yaw: -at.angle,
    velocity: [Math.cos(at.angle) * v, 0, Math.sin(at.angle) * v],
    linearDamping: crate ? 1.5 : ROLLING_DRAG,
    angularDamping: crate ? 0.8 : 0.4,
    half: [L / 2, hh, B / 2],
    mass: m,
    // A vehicle's weight sits low (engine, axles, floor).
    centreOfMass: { x: 0, y: wheeled ? -hh * 0.55 : 0, z: 0 },
    inertia: {
      x: (m / 12) * (H * H + B * B),
      y: (m / 12) * (L * L + B * B),
      z: (m / 12) * (L * L + H * H),
    },
    // A loose box slides on the tar; a body touching another grinds.
    friction: crate ? 0.25 : 0.6,
    restitution: 0.15,
    groups: groupsOf(spec.group),
    wheeled,
    enters: spec.enters !== undefined && spec.enters > 0 ? spec.enters : 0,
  };
}

/** Hangs a vehicle's four sprung wheels on its body. */
export function fitWheels(car: Wheels, spec: Actor, plan: BodyPlan) {
  const dims = dimsOf(spec.kind);
  const mount = dims.wheel + REST - SAG - plan.position[1];
  car.indexUpAxis = 1;
  car.setIndexForwardAxis = 0;
  const half = plan.half[0] * (dims.wheelbase / dims.length);
  // A boda rides on two wheels; its chassis stands on a narrow four (the
  // picture leans it), or it would fall over.
  const track = spec.kind === "boda" ? 0.5 : plan.half[2] * 2 * 0.84;
  for (const [x, z] of [
    [half, track / 2],
    [half, -track / 2],
    [-half, track / 2],
    [-half, -track / 2],
  ] as const) {
    car.addWheel(
      { x, y: mount, z },
      { x: 0, y: -1, z: 0 },
      { x: 0, y: 0, z: -1 },
      REST,
      dims.wheel,
    );
  }
  const grip = spec.grip ?? 0.8;
  for (let i = 0; i < 4; i += 1) {
    car.setWheelSuspensionStiffness(i, SPRING);
    car.setWheelSuspensionCompression(i, 3.2);
    car.setWheelSuspensionRelaxation(i, 4.2);
    car.setWheelMaxSuspensionTravel(i, 0.2);
    car.setWheelMaxSuspensionForce(i, plan.mass * G * 2.5);
    // Sideways the tyres hold a little better than they brake.
    car.setWheelFrictionSlip(i, grip * 1.25);
    car.setWheelSideFrictionStiffness(i, 1);
  }
}

/** One road user's mind and the body it drives. */
export type Driver = {
  spec: Actor;
  plan: BodyPlan;
  dims: Dims;
  body: Body;
  car: Wheels | null;
  path: Path;
  /** How far along its path its middle is (units). */
  s: number;
  stops: Stop[];
  heldSince: number | null;
  crashed: boolean;
  entered: boolean;
  /** What it wanted each step, for its reaction time. */
  wants: number[];
  hardest: { brake: number; t: number };
  /** The effort this step, for the brake lamps (m/s²). */
  effort: number;
  /** The sprung body's pitch and roll (radians) and how fast they move. */
  sway: { pitch: number; dPitch: number; roll: number; dRoll: number };
  /** Last step's flat velocity and heading, for the accelerations. */
  last: { vx: number; vz: number; angle: number } | null;
  /** Steering this step (radians, flat sense: positive turns toward +y). */
  steer: number;
  /** A walker's heading (flat radians) and velocity (m/s). */
  heading: number;
  walking: { x: number; z: number };
};

/** Everyone on one road, and the world they drive in. */
export type Traffic = {
  rapier: Rapier;
  world: World;
  /** Scene units in a metre. */
  metre: number;
  drivers: Driver[];
  /** Each actor's collider, by handle: who a ray or a collision found. */
  byCollider: Map<number, Driver>;
};

export function newTraffic(
  rapier: Rapier,
  world: World,
  metre: number,
): Traffic {
  return { rapier, world, metre, drivers: [], byCollider: new Map() };
}

/**
 * Takes a made body into the traffic: its driver, its wheels (a vehicle's
 * controller, made from the world), and, if it comes on later, held out of
 * the world until then. Returns how to take it out again.
 */
export function addDriver(
  traffic: Traffic,
  spec: Actor,
  plan: BodyPlan,
  body: Body,
  size = 1,
): Driver {
  const dims = dimsOf(spec.kind, size);
  let car: Wheels | null = null;
  if (plan.wheeled) {
    car = traffic.world.createVehicleController(body);
    fitWheels(car, spec, plan);
  }
  const path = pathOf(spec.path);
  const driver: Driver = {
    spec,
    plan,
    dims,
    body,
    car,
    path,
    s: spec.from ?? 0,
    stops: [...(spec.stops ?? [])].sort((p, q) => p.at - q.at),
    heldSince: null,
    crashed: false,
    entered: plan.enters === 0,
    wants: [],
    hardest: { brake: 0, t: 0 },
    effort: 0,
    sway: { pitch: 0, dPitch: 0, roll: 0, dRoll: 0 },
    last: null,
    steer: 0,
    heading: plan.heading,
    walking: { x: 0, z: 0 },
  };
  if (!driver.entered) body.setEnabled(false);
  for (let i = 0; i < body.numColliders(); i += 1) {
    traffic.byCollider.set(body.collider(i).handle, driver);
  }
  traffic.drivers.push(driver);
  return driver;
}

export function removeDriver(traffic: Traffic, driver: Driver) {
  const i = traffic.drivers.indexOf(driver);
  if (i >= 0) traffic.drivers.splice(i, 1);
  for (const [handle, d] of traffic.byCollider) {
    if (d === driver) traffic.byCollider.delete(handle);
  }
  if (driver.car) {
    try {
      traffic.world.removeVehicleController(driver.car);
    } catch {
      // The world went first (the scene closed): nothing left to free.
    }
  }
}

/** A body's velocity (m/s); a walker's as it is being walked. */
function velocityOf(d: Driver) {
  if (d.spec.kind === "walker") return d.walking;
  const v = d.body.linvel();
  return { x: v.x, z: v.z };
}

/** The flat heading (radians) of a body from its rotation. */
export function headingOf(q: { x: number; y: number; z: number; w: number }) {
  // The body's forward axis (+x) in the world.
  const fx = 1 - 2 * (q.y * q.y + q.z * q.z);
  const fz = 2 * (q.x * q.z - q.w * q.y);
  return Math.atan2(fz, fx);
}

/** Everyone's controls for the step starting at `t` (before the world steps). */
export function driveAll(traffic: Traffic, t: number) {
  for (const d of traffic.drivers) drive(d, traffic, t);
  const onlyRoad = (c: Collider) => !traffic.byCollider.has(c.handle);
  for (const d of traffic.drivers) {
    if (d.car && d.entered) {
      d.car.updateVehicle(STEP, undefined, undefined, onlyRoad);
    }
  }
}

/** After the world stepped: the sprung bodies settle. */
export function settleAll(traffic: Traffic) {
  for (const d of traffic.drivers) if (d.entered) sway(d);
}

/**
 * Two bodies met. A collision is a crash when they meet faster than a
 * nudge: both stop where they met (someone on foot stands still).
 */
export function contact(a: Driver, b: Driver, t: number): Crash | null {
  const va = velocityOf(a);
  const vb = velocityOf(b);
  const speed = Math.hypot(va.x - vb.x, va.z - vb.z);
  if (speed < 0.3) return null;
  a.crashed = true;
  b.crashed = true;
  return { t: round2(t), a: a.spec.id, b: b.spec.id, speed: round2(speed) };
}

/** Numbers per sample in a pose (`POSE_STRIDE`): see `drive.ts`. */
export type Sample = { key: Key; pose: readonly number[] };

/**
 * Where a road user is now, as a track's key (scene units) and the rest of
 * its pose for the 3D picture: the height of the body's middle above the
 * road, its pitch and roll on the springs, the wheels' turn and lock, and
 * the brake lamps. Written `into` a sample the caller reuses, when given
 * one (a step's samples are copied into the run, never kept).
 */
export function sampleOf(
  d: Driver,
  t: number,
  metre: number,
  into?: Sample & { pose: number[] },
): Sample {
  const p = d.body.translation();
  const theta =
    d.spec.kind === "walker" ? d.heading : headingOf(d.body.rotation());
  const car = d.car;
  const pose = into?.pose ?? new Array<number>(POSE_STRIDE);
  pose[0] = round3(p.y);
  pose[1] = round3(d.sway.pitch);
  pose[2] = round3(d.sway.roll);
  pose[3] = car ? round3(car.wheelRotation(2) ?? 0) : 0;
  pose[4] = round3(d.steer);
  pose[5] = d.effort < -0.4 ? 1 : 0;
  const key = into?.key ?? { t: 0, x: 0, y: 0 };
  key.t = Math.round(t * 1000) / 1000;
  key.x = round2(p.x * metre);
  key.y = round2(p.z * metre);
  key.r = (theta * 180) / Math.PI;
  if (into) return into;
  return { key, pose };
}

/** Speed along the ground (m/s). */
export function speedOf(d: Driver): number {
  const v = velocityOf(d);
  return round2(Math.hypot(v.x, v.z));
}

/** How far the sprung body pitches and rolls per m/s² (radians). */
const PITCH_PER = 0.0045;
const ROLL_PER = 0.006;
/** The body on its springs: natural frequency (rad/s) and damping ratio. */
const SWAY_W = 9;
const SWAY_Z = 0.55;

/**
 * The sprung body: dives under braking, squats pulling away, leans out of
 * a corner (a boda leans into it, all the way, as a rider does). A damped
 * spring toward where the accelerations put it, so it overshoots a little
 * and settles, as a car on its springs does.
 */
export function sway(d: Driver) {
  if (!d.car) return;
  const v3 = d.body.linvel();
  const angle = headingOf(d.body.rotation());
  const last = d.last;
  d.last = { vx: v3.x, vz: v3.z, angle };
  if (!last) return;
  const ax = (v3.x - last.vx) / STEP;
  const az = (v3.z - last.vz) / STEP;
  const fwd = { x: Math.cos(angle), y: Math.sin(angle) };
  const along = ax * fwd.x + az * fwd.y;
  const across = -ax * fwd.y + az * fwd.x;
  const boda = d.spec.kind === "boda";
  const pitchTo = -along * PITCH_PER * (boda ? 0.4 : 1);
  const rollTo = boda ? Math.atan2(across, G) : -across * ROLL_PER;
  const s = d.sway;
  const spring = (x: number, dx: number, to: number) =>
    -SWAY_W * SWAY_W * (x - to) - 2 * SWAY_Z * SWAY_W * dx;
  s.dPitch += spring(s.pitch, s.dPitch, pitchTo) * STEP;
  s.pitch += s.dPitch * STEP;
  if (boda) {
    s.roll += (rollTo - s.roll) * Math.min(1, STEP * 6);
  } else {
    s.dRoll += spring(s.roll, s.dRoll, rollTo) * STEP;
    s.roll += s.dRoll * STEP;
  }
}

/** The wanted acceleration from the Intelligent Driver Model (m/s²). */
export function idm(
  v: number,
  v0: number,
  dims: Pick<Dims, "accel" | "brake">,
): number {
  if (v0 <= 0.01) return -dims.brake * 2;
  return dims.accel * (1 - Math.pow(Math.max(0, v) / v0, 4));
}

/** The IDM's braking for a gap (m) closing at `closing` m/s. */
export function idmGap(
  v: number,
  gap: number,
  closing: number,
  dims: Pick<Dims, "accel" | "brake">,
  headway: number,
  s0: number,
): number {
  const { accel: a, brake: b } = dims;
  const sStar =
    s0 + Math.max(0, v * headway + (v * closing) / (2 * Math.sqrt(a * b)));
  return -a * Math.pow(sStar / Math.max(gap, 0.05), 2);
}

/**
 * Pure pursuit: the steering (radians, flat sense) that brings a vehicle
 * at `from` heading `angle` onto `target` (all metres), for a wheelbase.
 */
export function pursuit(
  from: { x: number; y: number },
  angle: number,
  target: { x: number; y: number },
  wheelbase: number,
  lock = 0.6,
): number {
  const tx = target.x - from.x;
  const ty = target.y - from.y;
  const alpha = Math.atan2(ty, tx) - angle;
  const sinA = Math.sin(Math.atan2(Math.sin(alpha), Math.cos(alpha)));
  const ld = Math.hypot(tx, ty) || 1;
  return Math.max(
    -lock,
    Math.min(lock, Math.atan((2 * wheelbase * sinA) / ld)),
  );
}

/** One driver's controls for the step starting at `t`. */
function drive(d: Driver, traffic: Traffic, t: number) {
  const M = traffic.metre;
  const kind = d.dims;
  if (!d.entered) {
    if (t < d.plan.enters) return;
    d.entered = true;
    d.body.setEnabled(true);
  }
  if (d.spec.kind === "crate") return;

  const body = d.body;
  const pos = body.translation();
  const flat = { x: pos.x, y: pos.z };

  // Someone on foot walks their path at their pace, waiting where told.
  if (d.spec.kind === "walker") {
    const waiting =
      d.crashed || t < (d.spec.waitFor ?? 0) || holding(d, t, 0, M);
    const pace = waiting ? 0 : d.spec.cruise;
    const step = pace * M * STEP;
    const next = pathAt(d.path, d.s + step);
    if (step > 0) d.heading = next.angle;
    d.walking = {
      x: Math.cos(d.heading) * pace,
      z: Math.sin(d.heading) * pace,
    };
    body.setNextKinematicTranslation({
      x: next.x / M,
      y: pos.y,
      z: next.y / M,
    });
    body.setNextKinematicRotation({
      x: 0,
      y: Math.sin(-d.heading / 2),
      z: 0,
      w: Math.cos(-d.heading / 2),
    });
    d.s += step;
    return;
  }

  const car = d.car;
  if (!car) return;
  const angle = headingOf(body.rotation());
  const fwd = { x: Math.cos(angle), y: Math.sin(angle) };
  const vel3 = body.linvel();
  const v = vel3.x * fwd.x + vel3.z * fwd.y;
  const grip = d.spec.grip ?? 0.8;
  const mass = body.mass();

  d.s = projectOnto(d.path, flat.x * M, flat.y * M, d.s);

  if (d.crashed) {
    // Wheels locked or wrecked: the tyres slide it to rest.
    for (let i = 0; i < 4; i += 1) {
      car.setWheelEngineForce(i, 0);
      car.setWheelBrake(i, mass * G);
      car.setWheelSteering(i, 0);
    }
    d.effort = -grip * G;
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
  let want = idm(v, v0, kind);
  // Easing off to a lower speed at a stated rate, not stamping on it.
  const easing =
    d.spec.then && t >= d.spec.then.t ? d.spec.then.rate : undefined;
  if (easing !== undefined && v0 > 0.01) want = Math.max(want, -easing);
  const front = d.s + (kind.length / 2) * M;
  const stop = d.stops[0];
  let atLine = Infinity;
  const seenLine =
    stop !== undefined &&
    (stop.after === undefined || t >= stop.after + (d.spec.reaction ?? 0.7));
  if (stop && seenLine) {
    if (holding(d, t, v, M)) {
      atLine = -b * 2;
    } else {
      const gap = Math.max(0, (stop.at - front) / M - 0.1);
      const allowed = Math.sqrt(2 * (stop.rate ?? 0.8 * b) * gap);
      atLine = Math.min(a, (allowed - v) * 4);
    }
  }
  if (d.spec.looks !== false) {
    const seen = look(d, traffic, fwd, v);
    if (seen) {
      want = Math.min(
        want,
        a +
          idmGap(v, seen.gap, v - seen.speed, kind, d.spec.headway ?? 1.2, 1.2),
      );
    }
  }
  const awake = t >= (d.spec.wakes ?? 0);
  if (awake) d.wants.push(want);
  const lag = Math.round((d.spec.reaction ?? 0.7) / STEP);
  const act = Math.min(
    atLine,
    awake && d.wants.length > lag ? d.wants[d.wants.length - 1 - lag]! : 0,
  );
  let accel = Math.max(-grip * G, Math.min(kind.accel, act));
  const emergency = d.spec.brakeAt;
  if (emergency && t >= emergency.t) {
    accel = -Math.min(emergency.decel, grip * G);
  }
  if (-accel > d.hardest.brake && v > 0.5) {
    d.hardest = { brake: round2(-accel), t: round2(t) };
  }
  d.effort = accel;
  let stopped = false;
  if ((v <= 0.02 && accel < 0) || (accel < 0 && v + accel * STEP < 0)) {
    // Stopped (or this step's braking stops it): the brakes hold it and
    // never push it back.
    body.setLinvel({ x: 0, y: vel3.y, z: 0 }, true);
    accel = 0;
    stopped = true;
  }
  // While driving, the engine also holds the speed against the rolling
  // drag, so a driver at their speed stays at it; in an emergency stop the
  // drag is part of the stated rate.
  if (v > 0.02 && (accel >= 0 || (emergency && t >= emergency.t))) {
    accel += ROLLING_DRAG * v;
  }
  // Rapier keeps added forces until reset: this step's effort only.
  body.resetForces(true);
  if (accel !== 0) {
    const force = accel * mass;
    body.addForce({ x: fwd.x * force, y: 0, z: fwd.y * force }, true);
  }
  for (let i = 0; i < 4; i += 1) {
    car.setWheelEngineForce(i, 0);
    car.setWheelBrake(i, stopped ? mass * G : 0);
  }

  // ---- steering: pure pursuit to a point ahead on the path ----
  const lookAhead = Math.max(3.2, Math.abs(v) * 1.1) * M;
  const target = pathAt(d.path, d.s + lookAhead);
  const aim = pursuit(
    flat,
    angle,
    { x: target.x / M, y: target.y / M },
    kind.wheelbase,
  );
  // The wheel turned toward that at a hand's pace.
  const most = STEER_RATE * STEP;
  const steer = d.steer + Math.max(-most, Math.min(most, aim - d.steer));
  d.steer = steer;
  // The engine's steering turns the other way round (about +y).
  car.setWheelSteering(0, -steer);
  car.setWheelSteering(1, -steer);
}

/** Stopped at its line and waiting out the hold; true while it must stay. */
function holding(d: Driver, t: number, v: number, M: number): boolean {
  const stop = d.stops[0];
  if (!stop) return false;
  if (stop.after !== undefined && t < stop.after) return false;
  const front = d.s + (d.dims.length / 2) * M;
  if (d.heldSince === null) {
    if (Math.abs(v) < 0.35 && stop.at - front < 0.4 * M) {
      d.heldSince = t;
      if (d.spec.kind !== "walker") {
        const y = d.body.linvel().y;
        d.body.setLinvel({ x: 0, y, z: 0 }, true);
      }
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

type Seen = { gap: number; speed: number };

/**
 * One ray a road, aimed afresh for every look: Rapier reads it only during
 * `castRay`, so a driver's three looks a step need not make three.
 */
const rays = new WeakMap<Traffic, InstanceType<Rapier["Ray"]>>();

function rayOf(traffic: Traffic) {
  let ray = rays.get(traffic);
  if (!ray) {
    ray = new traffic.rapier.Ray({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 });
    rays.set(traffic, ray);
  }
  return ray;
}

function hitAlong(
  traffic: Traffic,
  d: Driver,
  from: { x: number; y: number },
  dir: { x: number; y: number },
  reach: number,
): { driver: Driver; toi: number } | null {
  const ray = rayOf(traffic);
  ray.origin.x = from.x;
  ray.origin.y = EYE;
  ray.origin.z = from.y;
  ray.dir.x = dir.x;
  ray.dir.y = 0;
  ray.dir.z = dir.y;
  const hit = traffic.world.castRay(
    ray,
    reach,
    true,
    undefined,
    undefined,
    undefined,
    d.body,
    (c) => traffic.byCollider.has(c.handle),
  );
  if (!hit) return null;
  const other = traffic.byCollider.get(hit.collider.handle);
  if (!other || other === d) return null;
  return { driver: other, toi: hit.timeOfImpact };
}

function speedAlong(o: Driver, fwd: { x: number; y: number }) {
  if (o.spec.kind === "walker") {
    return o.walking.x * fwd.x + o.walking.z * fwd.y;
  }
  const ov = o.body.linvel();
  return ov.x * fwd.x + ov.z * fwd.y;
}

/** The nearest thing in the way, from rays cast ahead of the nose. */
function look(
  d: Driver,
  traffic: Traffic,
  fwd: { x: number; y: number },
  v: number,
): Seen | null {
  const kind = d.dims;
  const reach = Math.max(14, v * 4);
  if (d.spec.sees === "path") return lookAlong(d, traffic, fwd, reach);
  const p = d.body.translation();
  const side = { x: -fwd.y, y: fwd.x };
  let best: Seen | null = null;
  for (const offset of [-kind.breadth * 0.45, 0, kind.breadth * 0.45]) {
    const from = {
      x: p.x + fwd.x * (kind.length / 2 + 0.02) + side.x * offset,
      y: p.z + fwd.y * (kind.length / 2 + 0.02) + side.y * offset,
    };
    const hit = hitAlong(traffic, d, from, fwd, reach);
    if (hit && (!best || hit.toi < best.gap)) {
      best = { gap: hit.toi, speed: speedAlong(hit.driver, fwd) };
    }
  }
  return best;
}

/**
 * The nearest thing on the road it is about to take: rays laid along its
 * path ahead, a step at a time, down its middle and both its sides.
 */
function lookAlong(
  d: Driver,
  traffic: Traffic,
  fwd: { x: number; y: number },
  reach: number,
): Seen | null {
  const M = traffic.metre;
  const STEP_M = 1.5;
  const kind = d.dims;
  const nose = d.s + (kind.length / 2) * M;
  let best: Seen | null = null;
  for (const offset of [-kind.breadth * 0.45, 0, kind.breadth * 0.45]) {
    let travelled = 0;
    let prev = pathAt(d.path, nose);
    while (travelled < Math.min(reach, best?.gap ?? reach)) {
      const next = pathAt(d.path, nose + (travelled + STEP_M) * M);
      const side = (q: { x: number; y: number; angle: number }) => ({
        x: q.x / M - Math.sin(q.angle) * offset,
        y: q.y / M + Math.cos(q.angle) * offset,
      });
      const from = side(prev);
      const to = side(next);
      const len = Math.hypot(to.x - from.x, to.y - from.y) || 1;
      const dir = { x: (to.x - from.x) / len, y: (to.y - from.y) / len };
      const hit = hitAlong(traffic, d, from, dir, len);
      if (hit) {
        const gap = travelled + hit.toi;
        if (!best || gap < best.gap) {
          best = { gap, speed: speedAlong(hit.driver, fwd) };
        }
      }
      travelled += STEP_M;
      prev = next;
    }
  }
  return best;
}

// ---- how close two came ------------------------------------------------------

/** A footprint on the flat (m): its middle, heading and half sizes. */
export type Footprint = {
  x: number;
  y: number;
  angle: number;
  hl: number;
  hw: number;
};

export function footprintOf(d: Driver): Footprint {
  const p = d.body.translation();
  const angle =
    d.spec.kind === "walker" ? d.heading : headingOf(d.body.rotation());
  return {
    x: p.x,
    y: p.z,
    angle,
    hl: d.dims.length / 2,
    hw: d.dims.breadth / 2,
  };
}

function corners(f: Footprint) {
  const c = Math.cos(f.angle);
  const s = Math.sin(f.angle);
  return [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ].map(([i, j]) => {
    const lx = i! * f.hl;
    const ly = j! * f.hw;
    return { x: f.x + lx * c - ly * s, y: f.y + lx * s + ly * c };
  });
}

function pointToBox(p: { x: number; y: number }, f: Footprint) {
  const dx = p.x - f.x;
  const dy = p.y - f.y;
  const lx = dx * Math.cos(f.angle) + dy * Math.sin(f.angle);
  const ly = -dx * Math.sin(f.angle) + dy * Math.cos(f.angle);
  const ox = Math.max(0, Math.abs(lx) - f.hl);
  const oy = Math.max(0, Math.abs(ly) - f.hw);
  return Math.hypot(ox, oy);
}

/** Edge-to-edge gap between two footprints (m). */
export function edgeGap(a: Footprint, b: Footprint): number {
  let best = Infinity;
  for (const p of corners(a)) best = Math.min(best, pointToBox(p, b));
  for (const p of corners(b)) best = Math.min(best, pointToBox(p, a));
  return Math.max(0, best);
}
