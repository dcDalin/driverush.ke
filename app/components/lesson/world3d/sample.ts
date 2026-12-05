/**
 * Where an actor is at a moment of a run: its track (the flat, scene
 * units, one sample a physics step: 60 a second) and the physics' pose
 * (`LiveRun.poses`: height, pitch, roll, wheel turn, steering, brake
 * lamps), read between samples. A track built by hand has no pose: it
 * stands level on the road, and is driven the way a car drives (its
 * stretches eased as their keys say, its nose the way it goes, its front
 * wheels turned by how it turns: `drivenAt`). A run still being played is read up to its
 * last sample (the physics is always a step ahead of the clock).
 */
import { METRE, POSE_STRIDE } from "~/lib/lesson/sim/drive";
import type { Key, Track } from "~/lib/lesson/sim/track";

/** Scene units to metres (the street scenes' scale, unless given). */
export const toMetres = (units: number, metre: number = METRE) => units / metre;

export type Pose = {
  /** On the flat, metres (world x and z). */
  x: number;
  z: number;
  /** Heading on the flat (radians, x toward z). */
  heading: number;
  /** The body's middle above the road (m), or null with no physics pose. */
  height: number | null;
  pitch: number;
  roll: number;
  /** The wheels' turn (radians) and the steering lock (radians, flat sense). */
  spin: number | null;
  steer: number;
  braking: boolean;
  /** Shown (1) or not yet seen (0). */
  opacity: number;
};

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
/** An angle (radians) brought into −π..π. */
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** From `a` to `b` (degrees) the short way round: 179° to −179° is 2°, not 358°. */
const lerpDegrees = (a: number, b: number, k: number) =>
  a + (((((b - a) % 360) + 540) % 360) - 180) * k;
const smoothstep = (lo: number, hi: number, v: number) => {
  const k = Math.min(1, Math.max(0, (v - lo) / (hi - lo)));
  return k * k * (3 - 2 * k);
};

/**
 * How a stretch of a hand-made track is driven (`Key.ease`): at a steady
 * speed, or speeding up from rest / slowing to rest at a steady rate (the
 * square: what a car's constant pull or braking draws).
 */
const EASES: Record<string, (k: number) => number> = {
  linear: (k) => k,
  "ease-in": (k) => k * k,
  "ease-out": (k) => 1 - (1 - k) * (1 - k),
  "ease-in-out": (k) => (k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) * (1 - k)),
};

/** Samples a second in a run's track (one a physics step). */
export const SAMPLE_HZ = 60;

/** The index of the key at or before `t`, by the run's grid then a nudge. */
function indexAt(track: Track, t: number): number {
  if (track.length === 0) return 0;
  let i = Math.min(track.length - 1, Math.max(0, Math.floor(t * SAMPLE_HZ)));
  while (i > 0 && track[i]!.t > t) i -= 1;
  while (i < track.length - 1 && track[i + 1]!.t <= t) i += 1;
  return i;
}

/** How far through the stretch from key `i` a moment `t` is (0 to 1), eased. */
function along(track: Track, i: number, t: number): number {
  const a = track[i]!;
  const b = track[i + 1] ?? a;
  const span = b.t - a.t;
  const k = span > 0 ? Math.min(1, Math.max(0, (t - a.t) / span)) : 0;
  const ease = a.ease === undefined ? undefined : EASES[a.ease];
  return ease ? ease(k) : k;
}

/** Where a hand-made track has it at `t` (scene units). */
function placeAt(track: Track, t: number): { x: number; y: number } {
  const i = indexAt(track, t);
  const a = track[i]!;
  const b = track[i + 1] ?? a;
  const k = along(track, i, t);
  return { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) };
}

/** Faster than this between two samples (m/s), a track jumped (a loop going round). */
const JUMP = 40;
/** Half the window a hand-made track's way is read over (s). */
const NEAR = 0.18;

/**
 * Which way a hand-made track is going at `t` and how fast (m/s), read
 * over a short window either side (so a corner between two keys is turned
 * through, not snapped), leaving out a side where the track jumps.
 */
function travelAt(
  track: Track,
  t: number,
  metre: number,
  carried: Carried,
): { angle: number; speed: number } {
  const t0 = track[0]!.t;
  const t1 = track[track.length - 1]!.t;
  const here = placeAt(track, t);
  let dx = 0;
  let dy = 0;
  let dt = 0;
  for (const side of [-1, 1] as const) {
    const u = Math.min(t1, Math.max(t0, t + side * NEAR));
    const span = Math.abs(u - t);
    if (span < 1e-4) continue;
    const there = placeAt(track, u);
    const ex = (there.x - here.x) * side + carried.x * span;
    const ey = (there.y - here.y) * side + carried.y * span;
    if (Math.hypot(ex, ey) / metre / span > JUMP) continue;
    dx += ex;
    dy += ey;
    dt += span;
  }
  if (dt === 0) return { angle: 0, speed: 0 };
  return { angle: Math.atan2(dy, dx), speed: Math.hypot(dx, dy) / metre / dt };
}

/**
 * How fast the frame a track is drawn in moves itself (scene units a
 * second): a track drawn relative to a moving lorry goes along the road
 * with it, and turns as the car truly goes.
 */
export type Carried = { x: number; y: number };
const STILL: Carried = { x: 0, y: 0 };

/** A car's wheelbase (m), for the lock a hand-made turn is drawn with. */
const WHEELBASE = 2.6;
/** The most the front wheels turn (radians), as the physics' drivers. */
const LOCK = 0.6;

/**
 * A hand-made track's heading and steering at `t`, as a car would have
 * them: going along, its nose points the way it goes (backing, its tail
 * does), turning in from the keys' heading as it pulls away; its front
 * wheels turned by how fast it turns for its speed (a car turns about its
 * rear axle: tan(lock) = wheelbase × turn rate / speed).
 */
function drivenAt(
  track: Track,
  t: number,
  keyed: number,
  metre: number,
  carried: Carried,
): { heading: number; steer: number } {
  const now = travelAt(track, t, metre, carried);
  if (now.speed < 0.15) return { heading: keyed, steer: 0 };
  // Backing up: the way it goes is opposite the way its nose points.
  const back = Math.cos(now.angle - keyed) < -0.2;
  const nose = back ? wrap(now.angle + Math.PI) : now.angle;
  const w = smoothstep(0.15, 0.9, now.speed);
  const heading = keyed + wrap(nose - keyed) * w;
  const before = travelAt(track, t - 0.1, metre, carried);
  const after = travelAt(track, t + 0.1, metre, carried);
  if (before.speed < 0.3 || after.speed < 0.3) return { heading, steer: 0 };
  const turn = wrap(after.angle - before.angle) / 0.2;
  const v = back ? -now.speed : now.speed;
  const steer = Math.atan((WHEELBASE * turn) / v) * w;
  return { heading, steer: Math.min(LOCK, Math.max(-LOCK, steer)) };
}

export function poseAt(
  track: Track,
  pose: readonly number[] | undefined,
  t: number,
  out: Pose,
  metre: number = METRE,
  carried: Carried = STILL,
): Pose {
  if (track.length === 0) {
    // Not on the road yet (a run that has not reached it): not drawn.
    out.opacity = 0;
    return out;
  }
  const i = indexAt(track, t);
  const a: Key = track[i]!;
  const b: Key = track[i + 1] ?? a;
  const n = POSE_STRIDE;
  const physics = pose !== undefined && pose.length >= (i + 1) * n;
  // A run's samples are a physics step apart: read straight between them.
  const k = along(track, i, t);
  out.x = lerp(a.x, b.x, k) / metre;
  out.z = lerp(a.y, b.y, k) / metre;
  const keyed = (lerpDegrees(a.r ?? 0, b.r ?? a.r ?? 0, k) * Math.PI) / 180;
  out.opacity = a.o ?? 1;
  if (physics) {
    out.heading = keyed;
    const j = Math.min(i + 1, pose.length / n - 1);
    const at = (field: number) =>
      lerp(pose[i * n + field]!, pose[j * n + field]!, k);
    out.height = at(0);
    out.pitch = at(1);
    out.roll = at(2);
    out.spin = at(3);
    out.steer = at(4);
    out.braking = pose[i * n + 5]! > 0.5;
  } else {
    const driven =
      track.length > 1
        ? drivenAt(track, t, keyed, metre, carried)
        : { heading: keyed, steer: 0 };
    out.heading = driven.heading;
    out.steer = driven.steer;
    out.height = null;
    out.pitch = 0;
    out.roll = 0;
    out.spin = null;
    out.braking = false;
  }
  return out;
}

export const emptyPose = (): Pose => ({
  x: 0,
  z: 0,
  heading: 0,
  height: null,
  pitch: 0,
  roll: 0,
  spin: null,
  steer: 0,
  braking: false,
  opacity: 1,
});
