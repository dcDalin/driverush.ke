/**
 * Plays the drill's captured human motion (`arm-signal-motion.gen.ts`, from
 * the CMU motion capture database by `npm run drill:motion`) as rig poses,
 * and layers it under an exact pose: the signal stays the handbook's, the
 * person around it moves as a real one did.
 */
import type { DrillArm } from "~/data/theory-drill";

import {
  MOTION_CLIPS,
  MOTION_FPS,
  MOTION_STRIDE,
} from "./arm-signal-motion.gen";
import type {
  ArmPose,
  BodyDir,
  BodyPose,
  LegPose,
  Look,
} from "./arm-signal-rig";

export type MotionFrame = {
  R: ArmPose;
  L: ArmPose;
  legs: { R: LegPose; L: LegPose };
  look: Look;
};

const decoded = new Map<DrillArm, Float32Array>();
const means = new Map<DrillArm, MotionFrame>();

function clipOf(id: DrillArm): Float32Array {
  let clip = decoded.get(id);
  if (!clip) {
    const bin = atob(MOTION_CLIPS[id].data);
    clip = new Float32Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      // Signed bytes: hundredths.
      const b = bin.charCodeAt(i);
      clip[i] = (b > 127 ? b - 256 : b) / 100;
    }
    decoded.set(id, clip);
  }
  return clip;
}

function frameAt(values: (i: number) => number): MotionFrame {
  const v3 = (i: number): BodyDir => [values(i), values(i + 1), values(i + 2)];
  const arm = (o: number): ArmPose => ({
    upper: v3(o),
    fore: v3(o + 3),
    hand: v3(o + 6),
    palm: v3(o + 9),
  });
  const leg = (o: number): LegPose => ({
    thigh: v3(o),
    calf: v3(o + 3),
    foot: v3(o + 6),
  });
  return {
    R: arm(0),
    L: arm(12),
    legs: { R: leg(24), L: leg(33) },
    look: {
      twist: values(42),
      lean: values(43),
      headYaw: values(44),
      headPitch: values(45),
    },
  };
}

/** The captured pose `t` seconds into a signal's loop (frames blended). */
export function motionAt(id: DrillArm, t: number): MotionFrame {
  const clip = clipOf(id);
  const n = MOTION_CLIPS[id].n;
  const at = (((t * MOTION_FPS) % n) + n) % n;
  const a = Math.floor(at);
  const b = (a + 1) % n;
  const k = at - a;
  return frameAt(
    (i) =>
      clip[a * MOTION_STRIDE + i]! * (1 - k) + clip[b * MOTION_STRIDE + i]! * k,
  );
}

/** A loop's average pose: what its small movements are measured from. */
export function motionMean(id: DrillArm): MotionFrame {
  let mean = means.get(id);
  if (!mean) {
    const clip = clipOf(id);
    const n = MOTION_CLIPS[id].n;
    mean = frameAt((i) => {
      let s = 0;
      for (let f = 0; f < n; f++) s += clip[f * MOTION_STRIDE + i]!;
      return s / n;
    });
    means.set(id, mean);
  }
  return mean;
}

const nudge = (
  to: BodyDir,
  now: BodyDir,
  mean: BodyDir,
  k: number,
): BodyDir => [
  to[0] + (now[0] - mean[0]) * k,
  to[1] + (now[1] - mean[1]) * k,
  to[2] + (now[2] - mean[2]) * k,
];

/**
 * `target`, moved by how far the captured arm is from its own average:
 * the exact signal, held the way a person holds it.
 */
export function layered(
  target: ArmPose,
  now: ArmPose,
  mean: ArmPose,
  k: number,
): ArmPose {
  return {
    ...target,
    upper: nudge(target.upper, now.upper, mean.upper, k),
    fore: nudge(target.fore, now.fore, mean.fore, k),
    hand: nudge(target.hand, now.hand, mean.hand, k * 0.8),
    palm: nudge(target.palm, now.palm, mean.palm, k * 0.3),
  };
}

/** The captured trunk and head, scaled down where the scene needs it. */
export function lookFrom(
  look: Look,
  add: Look = {},
  k = 1,
): NonNullable<BodyPose["look"]> {
  return {
    twist: (look.twist ?? 0) * k + (add.twist ?? 0),
    lean: (look.lean ?? 0) * k + (add.lean ?? 0),
    headYaw: (look.headYaw ?? 0) * k + (add.headYaw ?? 0),
    headPitch: (look.headPitch ?? 0) * k + (add.headPitch ?? 0),
    headTilt: add.headTilt ?? 0,
  };
}

const STAND: { R: LegPose; L: LegPose } = {
  R: { thigh: [0, -1, 0.06], calf: [0, -1, 0.03], foot: [1, -0.45, 0.05] },
  L: { thigh: [0, -1, -0.06], calf: [0, -1, -0.03], foot: [1, -0.45, -0.05] },
};

/**
 * Captured legs drawn `k` of the way to standing still: a person who keeps
 * their place (a marshal at the kerb) but still shifts their weight.
 */
export function calmLegs(
  legs: MotionFrame["legs"],
  k: number,
): MotionFrame["legs"] {
  const mix = (a: BodyDir, b: BodyDir): BodyDir => [
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k,
  ];
  const leg = (s: "R" | "L"): LegPose => ({
    thigh: mix(legs[s].thigh, STAND[s].thigh),
    calf: mix(legs[s].calf, STAND[s].calf),
    foot: mix(legs[s].foot, STAND[s].foot),
  });
  return { R: leg("R"), L: leg("L") };
}
