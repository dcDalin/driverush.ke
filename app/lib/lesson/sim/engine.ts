/**
 * The traffic physics itself: Rapier (3D, its deterministic build) at a
 * fixed 1/60 s step. Every vehicle is a rigid body on four ray-cast wheels
 * with real suspension, so it dives when it brakes, squats when it pulls
 * away, leans in a corner and slides when the tyres give up. People on foot
 * are kinematic (felt, never shoved); a crate is a loose box.
 *
 * The drivers are the same as before (see `drive.ts`): pure pursuit along
 * their path for the steering, the Intelligent Driver Model for how hard to
 * go or stop, a reaction time, lines to stop at, rays cast ahead to find
 * what is in the way. Longitudinal effort is applied at the tyres' contact
 * height (so the body pitches as a real one does) and limited by grip, so
 * a stopping distance is the one the lessons teach; sideways the tyres hold
 * only as hard as their friction allows.
 *
 * Flat (scene) x, y map to the world's x, z; y is up. A heading θ on the
 * flat (x toward y) is a turn of -θ about the world's up axis.
 *
 * Only Node (the bake, the tests) and the authoring tools load this: the
 * learner's phone plays the baked runs (`runs.ts`) and never downloads
 * the engine.
 */
import RAPIER from "@dimforge/rapier3d-deterministic-compat";

import type { Key } from "~/lib/lesson/sim/track";

import {
  type Actor,
  type ActorKind,
  BUMPER,
  type Crash,
  KIND,
  type SimInput,
  type SimResult,
  type Stop,
} from "./drive";
import { type Path, pathAt, pathOf, projectOnto } from "./path";

const G = 9.81;
const STEP = 1 / 60;
const SAMPLE = 1 / 30;
const SAMPLE_EVERY = Math.round(SAMPLE / STEP);
/** Rolling drag (linear damping, per second). */
const ROLLING_DRAG = 0.05;
/** Suspension: stiffness per unit of mass (Rapier multiplies by the mass). */
const SPRING = 30;
const REST = 0.25;
/** How far the springs sit compressed at rest. */
const SAG = G / (4 * SPRING);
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

type Dims = {
  length: number;
  breadth: number;
  height: number;
  mass: number;
  wheelbase: number;
  wheel: number;
  accel: number;
  brake: number;
};

type Driver = {
  spec: Actor;
  dims: Dims;
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  car: RAPIER.DynamicRayCastVehicleController | null;
  /** Half the collider's height (m). */
  hh: number;
  path: Path;
  s: number;
  stops: Stop[];
  heldSince: number | null;
  crashed: boolean;
  entered: boolean;
  wants: number[];
  hardest: { brake: number; t: number };
  /** The effort this step, for the brake lamps (m/s²). */
  effort: number;
  /** The sprung body's pitch and roll (radians) and how fast they move. */
  sway: { pitch: number; dPitch: number; roll: number; dRoll: number };
  /** The heading last recorded (degrees, unwrapped: a track turns smoothly). */
  r: number | null;
  /** Last step's flat velocity and heading, for the accelerations. */
  last: { vx: number; vz: number; angle: number } | null;
  /** Steering this step (radians, flat sense: positive turns toward +y). */
  steer: number;
  /** A walker's heading (flat radians) and velocity (m/s). */
  heading: number;
  walking: { x: number; z: number };
};

let ready: Promise<void> | null = null;

/** Loads the engine's WebAssembly once. */
export function loadRapier(): Promise<void> {
  ready ??= RAPIER.init();
  return ready;
}

export function runRapier(input: SimInput): SimResult {
  const M = input.metre ?? 9.9;
  const SIZE = input.size ?? 1;
  const { actors, seconds, watch } = input;

  const dimsOf = (kind: ActorKind): Dims => {
    const k = KIND[kind];
    return {
      ...k,
      length: k.length * SIZE,
      breadth: k.breadth * SIZE,
      wheelbase: k.wheelbase * SIZE,
    };
  };

  const world = new RAPIER.World({ x: 0, y: -G, z: 0 });
  world.timestep = STEP;
  const ground = world.createCollider(
    RAPIER.ColliderDesc.cuboid(5000, 0.5, 5000)
      .setTranslation(0, -0.5, 0)
      .setFriction(0.8),
  );

  // Groups that never touch (a crate and the lorry it just fell off): a
  // group is one membership bit and filters out only that bit; everyone
  // else is bit 0 and meets all.
  const groupsOf = (group: number | undefined) => {
    if (!group) return (0x0001 << 16) | 0xffff;
    const bit = 1 << Math.min(15, Math.max(1, group));
    return (bit << 16) | (0xffff & ~bit);
  };

  const drivers: Driver[] = [];
  const byHandle = new Map<number, Driver>();
  const yawQuat = (theta: number) => ({
    x: 0,
    y: Math.sin(-theta / 2),
    z: 0,
    w: Math.cos(-theta / 2),
  });

  for (const spec of actors) {
    const dims = dimsOf(spec.kind);
    const path = pathOf(spec.path);
    const s = spec.from ?? 0;
    const at = pathAt(path, s);
    const walker = spec.kind === "walker";
    const crate = spec.kind === "crate";
    const wheeled = !walker && !crate;
    // A vehicle's box runs from bumper height to its roof; its wheels hang
    // from where the springs meet the body.
    const bottom = wheeled ? BUMPER : 0;
    const hh = Math.max(0.2, (dims.height - bottom) / 2);
    const y = bottom + hh;
    const mount = dims.wheel + REST - SAG - y;
    const v = spec.speed ?? 0;
    const desc = (
      walker
        ? RAPIER.RigidBodyDesc.kinematicPositionBased()
        : RAPIER.RigidBodyDesc.dynamic()
    )
      .setTranslation(at.x / M, y, at.y / M)
      .setRotation(yawQuat(at.angle))
      .setLinvel(Math.cos(at.angle) * v, 0, Math.sin(at.angle) * v)
      .setLinearDamping(crate ? 1.5 : ROLLING_DRAG)
      .setAngularDamping(crate ? 0.8 : 0.4)
      .setCcdEnabled(true)
      // Only yaw is the body's own: Rapier's ray-cast wheels hold its
      // height but not its pitch or roll, so those are the sprung body's
      // (`Sway`), worked out from how hard it brakes and corners.
      .enabledRotations(false, true, false);
    const body = world.createRigidBody(desc);
    const L = dims.length;
    const B = dims.breadth;
    const H = hh * 2;
    const m = dims.mass;
    const colliderDesc = RAPIER.ColliderDesc.cuboid(L / 2, hh, B / 2)
      .setMassProperties(
        m,
        // A vehicle's weight sits low (engine, axles, floor).
        { x: 0, y: wheeled ? -hh * 0.55 : 0, z: 0 },
        {
          x: (m / 12) * (H * H + B * B),
          y: (m / 12) * (L * L + B * B),
          z: (m / 12) * (L * L + H * H),
        },
        { x: 0, y: 0, z: 0, w: 1 },
      )
      // A loose box slides on the tar; a body touching another grinds.
      .setFriction(crate ? 0.25 : 0.6)
      .setRestitution(0.15)
      .setCollisionGroups(groupsOf(spec.group))
      .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS)
      .setActiveCollisionTypes(
        RAPIER.ActiveCollisionTypes.DEFAULT |
          RAPIER.ActiveCollisionTypes.KINEMATIC_FIXED,
      )
      // Someone on foot is solid: a car that reaches them stops against
      // them, never drives through.
      .setSensor(false);
    const collider = world.createCollider(colliderDesc, body);

    let car: RAPIER.DynamicRayCastVehicleController | null = null;
    if (wheeled) {
      car = world.createVehicleController(body);
      car.indexUpAxis = 1;
      car.setIndexForwardAxis = 0;
      const half = dims.wheelbase / 2;
      // A boda rides on two wheels; its chassis stands on a narrow four
      // (the picture leans it), or it would fall over.
      const track = spec.kind === "boda" ? 0.5 : B * 0.84;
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
        car.setWheelMaxSuspensionForce(i, m * G * 2.5);
        // Sideways the tyres hold a little better than they brake.
        car.setWheelFrictionSlip(i, grip * 1.25);
        car.setWheelSideFrictionStiffness(i, 1);
      }
    }

    const entersLater = spec.enters !== undefined && spec.enters > 0;
    if (entersLater) {
      body.setEnabled(false);
      collider.setEnabled(false);
    }

    const driver: Driver = {
      spec,
      dims,
      body,
      collider,
      car,
      hh,
      path,
      s,
      stops: [...(spec.stops ?? [])].sort((p, q) => p.at - q.at),
      heldSince: null,
      crashed: false,
      entered: !entersLater,
      wants: [],
      hardest: { brake: 0, t: 0 },
      effort: 0,
      sway: { pitch: 0, dPitch: 0, roll: 0, dRoll: 0 },
      last: null,
      r: null,
      steer: 0,
      heading: at.angle,
      walking: { x: 0, z: 0 },
    };
    drivers.push(driver);
    byHandle.set(collider.handle, driver);
  }

  const crashes: Crash[] = [];
  const events = new RAPIER.EventQueue(true);
  const tracks: Record<string, Key[]> = {};
  const poses: Record<string, number[]> = {};
  for (const d of drivers) {
    tracks[d.spec.id] = [];
    poses[d.spec.id] = [];
  }
  let closest: SimResult["closest"] = null;
  const steps = Math.ceil(seconds / STEP);
  let now = 0;

  const onlyGround = (c: RAPIER.Collider) => c.handle === ground.handle;

  for (let i = 0; i <= steps; i += 1) {
    now = i * STEP;
    if (i % SAMPLE_EVERY === 0 || i === steps) {
      record(drivers, tracks, poses, now, M);
      closest = measure(drivers, watch, now, closest);
    }
    if (i === steps) break;
    for (const d of drivers) drive(d, world, now, M, byHandle);
    for (const d of drivers) {
      if (d.car && d.entered) {
        d.car.updateVehicle(STEP, undefined, undefined, onlyGround);
      }
    }
    world.step(events);
    for (const d of drivers) if (d.entered) sway(d);
    events.drainCollisionEvents((h1, h2, started) => {
      if (!started) return;
      const a = byHandle.get(h1);
      const b = byHandle.get(h2);
      if (!a || !b) return;
      const va = velocityOf(a);
      const vb = velocityOf(b);
      const speed = Math.hypot(va.x - vb.x, va.z - vb.z);
      if (speed < 0.3) return;
      crashes.push({
        t: round2(now + STEP),
        a: a.spec.id,
        b: b.spec.id,
        speed: round2(speed),
      });
      for (const d of [a, b]) {
        // Both stop where they met (someone on foot stands still).
        d.crashed = true;
      }
    });
  }

  const speeds: Record<string, number> = {};
  const hardest: SimResult["hardest"] = {};
  for (const d of drivers) {
    const v = velocityOf(d);
    speeds[d.spec.id] = round2(Math.hypot(v.x, v.z));
    hardest[d.spec.id] = d.hardest;
  }
  events.free();
  world.free();
  return { tracks, crashes, closest, speeds, hardest, poses };
}

/** A body's velocity (m/s); a walker's as it is being walked. */
function velocityOf(d: Driver) {
  if (d.spec.kind === "walker") return d.walking;
  const v = d.body.linvel();
  return { x: v.x, z: v.z };
}

/** The flat heading (radians) of a body from its rotation. */
function headingOf(q: { x: number; y: number; z: number; w: number }) {
  // The body's forward axis (+x) in the world.
  const fx = 1 - 2 * (q.y * q.y + q.z * q.z);
  const fz = 2 * (q.x * q.z - q.w * q.y);
  return Math.atan2(fz, fx);
}

function record(
  drivers: readonly Driver[],
  tracks: Record<string, Key[]>,
  poses: Record<string, number[]>,
  t: number,
  M: number,
) {
  for (const d of drivers) {
    const p = d.body.translation();
    const q = d.body.rotation();
    const theta = d.spec.kind === "walker" ? d.heading : headingOf(q);
    let r = (theta * 180) / Math.PI;
    if (d.r !== null) r += Math.round((d.r - r) / 360) * 360;
    d.r = r;
    tracks[d.spec.id]!.push({
      t: round2(t),
      x: round2(p.x * M),
      y: round2(p.z * M),
      r: round2(r),
    });
    // The rest of the pose for the 3D picture: height of the body's
    // middle above the road, its rotation, the wheels' turn and lock,
    // and the brake lamps.
    const car = d.car;
    poses[d.spec.id]!.push(
      round3(p.y),
      round3(d.sway.pitch),
      round3(d.sway.roll),
      car ? round3(car.wheelRotation(2) ?? 0) : 0,
      round3(d.steer),
      d.effort < -0.4 ? 1 : 0,
    );
  }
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
function sway(d: Driver) {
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

/** One driver's controls for one step. */
function drive(
  d: Driver,
  world: RAPIER.World,
  t: number,
  M: number,
  byHandle: Map<number, Driver>,
) {
  const kind = d.dims;
  if (!d.entered) {
    if (t < (d.spec.enters ?? 0)) return;
    d.entered = true;
    d.body.setEnabled(true);
    d.collider.setEnabled(true);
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

  const car = d.car!;
  const angle = headingOf(body.rotation());
  const fwd = { x: Math.cos(angle), y: Math.sin(angle) };
  const vel3 = body.linvel();
  const vel = { x: vel3.x, y: vel3.z };
  const v = vel.x * fwd.x + vel.y * fwd.y;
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
  let want = v0 <= 0.01 ? -b * 2 : a * (1 - Math.pow(Math.max(0, v) / v0, 4));
  // Easing off to a lower speed at a stated rate, not stamping on it.
  const easing =
    d.spec.then && t >= d.spec.then.t ? d.spec.then.rate : undefined;
  if (easing !== undefined && v0 > 0.01) want = Math.max(want, -easing);
  const gapTo = (gap: number, closing: number, s0: number) => {
    const sStar =
      s0 +
      Math.max(
        0,
        v * (d.spec.headway ?? 1.2) + (v * closing) / (2 * Math.sqrt(a * b)),
      );
    return -a * Math.pow(sStar / Math.max(gap, 0.05), 2);
  };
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
    const seen = look(d, world, fwd, v, M, byHandle);
    if (seen) want = Math.min(want, a + gapTo(seen.gap, v - seen.speed, 1.2));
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
  const tx = target.x / M - flat.x;
  const ty = target.y / M - flat.y;
  const alpha = Math.atan2(ty, tx) - angle;
  const sinA = Math.sin(Math.atan2(Math.sin(alpha), Math.cos(alpha)));
  const ld = Math.hypot(tx, ty) || 1;
  const lock = 0.6;
  const steer = Math.max(
    -lock,
    Math.min(lock, Math.atan((2 * kind.wheelbase * sinA) / ld)),
  );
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

function hitAlong(
  world: RAPIER.World,
  d: Driver,
  from: { x: number; y: number },
  dir: { x: number; y: number },
  reach: number,
  byHandle: Map<number, Driver>,
): { driver: Driver; toi: number } | null {
  const ray = new RAPIER.Ray(
    { x: from.x, y: EYE, z: from.y },
    { x: dir.x, y: 0, z: dir.y },
  );
  const hit = world.castRay(
    ray,
    reach,
    true,
    undefined,
    undefined,
    undefined,
    d.body,
    (c) => byHandle.has(c.handle),
  );
  if (!hit) return null;
  const other = byHandle.get(hit.collider.handle);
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
  world: RAPIER.World,
  fwd: { x: number; y: number },
  v: number,
  M: number,
  byHandle: Map<number, Driver>,
): Seen | null {
  const kind = d.dims;
  const reach = Math.max(14, v * 4);
  if (d.spec.sees === "path")
    return lookAlong(d, world, fwd, reach, M, byHandle);
  const p = d.body.translation();
  const side = { x: -fwd.y, y: fwd.x };
  let best: Seen | null = null;
  for (const offset of [-kind.breadth * 0.45, 0, kind.breadth * 0.45]) {
    const from = {
      x: p.x + fwd.x * (kind.length / 2 + 0.02) + side.x * offset,
      y: p.z + fwd.y * (kind.length / 2 + 0.02) + side.y * offset,
    };
    const hit = hitAlong(world, d, from, fwd, reach, byHandle);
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
  world: RAPIER.World,
  fwd: { x: number; y: number },
  reach: number,
  M: number,
  byHandle: Map<number, Driver>,
): Seen | null {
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
      const hit = hitAlong(world, d, from, dir, len, byHandle);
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

/** Edge-to-edge gap between watched pairs, and when it was smallest. */
function measure(
  drivers: readonly Driver[],
  watch: SimInput["watch"],
  t: number,
  closest: SimResult["closest"],
): SimResult["closest"] {
  if (!watch) return closest;
  let out = closest;
  for (const [ia, ib] of watch) {
    const a = drivers.find((d) => d.spec.id === ia);
    const b = drivers.find((d) => d.spec.id === ib);
    if (!a || !b || !a.entered || !b.entered) continue;
    const gap = edgeGap(a, b);
    if (!out || gap < out.gap) {
      out = { a: ia, b: ib, gap: round2(gap), t: round2(t) };
    }
  }
  return out;
}

function frameOf(d: Driver) {
  const p = d.body.translation();
  const ang =
    d.spec.kind === "walker" ? d.heading : headingOf(d.body.rotation());
  return { x: p.x, y: p.z, ang };
}

function edgeGap(a: Driver, b: Driver): number {
  let best = Infinity;
  for (const p of corners(a)) best = Math.min(best, pointToBox(p, b));
  for (const p of corners(b)) best = Math.min(best, pointToBox(p, a));
  return Math.max(0, best);
}

function corners(d: Driver) {
  const { x, y, ang } = frameOf(d);
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  return [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ].map(([i, j]) => {
    const lx = (i! * d.dims.length) / 2;
    const ly = (j! * d.dims.breadth) / 2;
    return { x: x + lx * c - ly * s, y: y + lx * s + ly * c };
  });
}

function pointToBox(p: { x: number; y: number }, d: Driver) {
  const { x, y, ang } = frameOf(d);
  const dx = p.x - x;
  const dy = p.y - y;
  const lx = dx * Math.cos(ang) + dy * Math.sin(ang);
  const ly = -dx * Math.sin(ang) + dy * Math.cos(ang);
  const ox = Math.max(0, Math.abs(lx) - d.dims.length / 2);
  const oy = Math.max(0, Math.abs(ly) - d.dims.breadth / 2);
  return Math.hypot(ox, oy);
}
