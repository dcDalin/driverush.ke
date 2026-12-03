/**
 * Where an actor is at a moment of a run: its track (the flat, scene
 * units, 30 samples a second) and its baked pose (`SimResult.poses`:
 * height, pitch, roll, wheel turn, steering, brake lamps), read between
 * samples. A track built by hand has no pose: it stands level on the road.
 */
import type { Key, Track } from "~/components/lesson/custom/use-tracks";
import { METRE, POSE_STRIDE } from "~/lib/lesson/sim/drive";

/** Scene units to metres (the street scenes' scale, unless given). */
export const toMetres = (units: number, metre: number = METRE) => units / metre;

export type Pose = {
  /** On the flat, metres (world x and z). */
  x: number;
  z: number;
  /** Heading on the flat (radians, x toward z). */
  heading: number;
  /** The body's middle above the road (m), or null with no baked pose. */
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

/** The index of the key at or before `t`, by the 30 Hz grid then a nudge. */
function indexAt(track: Track, t: number): number {
  if (track.length === 0) return 0;
  let i = Math.min(track.length - 1, Math.max(0, Math.floor(t * 30)));
  while (i > 0 && track[i]!.t > t) i -= 1;
  while (i < track.length - 1 && track[i + 1]!.t <= t) i += 1;
  return i;
}

export function poseAt(
  track: Track,
  pose: readonly number[] | undefined,
  t: number,
  out: Pose,
  metre: number = METRE,
): Pose {
  const i = indexAt(track, t);
  const a: Key = track[i]!;
  const b: Key = track[i + 1] ?? a;
  const span = b.t - a.t;
  const k = span > 0 ? Math.min(1, Math.max(0, (t - a.t) / span)) : 0;
  out.x = lerp(a.x, b.x, k) / metre;
  out.z = lerp(a.y, b.y, k) / metre;
  out.heading = (lerp(a.r ?? 0, b.r ?? a.r ?? 0, k) * Math.PI) / 180;
  out.opacity = a.o ?? 1;
  const n = POSE_STRIDE;
  if (pose && pose.length >= (i + 1) * n) {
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
    out.height = null;
    out.pitch = 0;
    out.roll = 0;
    out.spin = null;
    out.steer = 0;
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
