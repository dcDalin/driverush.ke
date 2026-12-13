/**
 * The nine arm signals of the handbook (pp. 39 to 42), for
 * `arm-signal-stage.tsx`. Each says who gives it, which way they face (the
 * camera is the driver who must read it), where the camera stands, and the
 * pose at time `t` (seconds since the signal began).
 *
 * Owner, 2026-12-13: the movement must be a real person's, not posed by
 * hand. So every scene plays captured human motion (CMU's people directing
 * traffic, `arm-signal-motion.ts`): their legs, trunk, head and weight
 * shifts. A rhythmic signal is their own arm (the beckon, the slowing wave,
 * the circling forearm). A held signal is the handbook's exact pose with
 * their arm's small real movements layered on it, so it never drifts off
 * the signal. The rig's springs smooth it all.
 *
 * Arms point in the body frame [forward, up, their right]. Kenya drives on
 * the left: a driver sits on the right and signals with the right arm out
 * of the window.
 */
import type { DrillArm } from "~/data/theory-drill";

import {
  calmLegs,
  layered,
  lookFrom,
  motionAt,
  motionMean,
} from "./arm-signal-motion";
import type { ArmPose, BodyDir, BodyPose } from "./arm-signal-rig";

type Vec3 = [number, number, number];

export type SignalScene = {
  who: "officer" | "marshal" | "driver";
  /** Which way the person faces: radians about the vertical, 0 = at the camera. */
  facing: number;
  camera: { position: Vec3; target: Vec3 };
  pose: (t: number) => BodyPose;
  /** A held STOP sign's pole, from the right hand, at time `t`. */
  pole?: (t: number) => BodyDir;
};

const DEG = Math.PI / 180;

/** Smooth 0 to 1 as `x` goes from 0 to 1. */
const ease = (x: number): number => {
  const k = Math.min(1, Math.max(0, x));
  return k * k * (3 - 2 * k);
};

/** A pulse that rises over `up` s, holds `hold` s and falls over `up` s. */
function pulse(t: number, up: number, hold: number): number {
  if (t < 0) return 0;
  if (t < up) return ease(t / up);
  if (t < up + hold) return 1;
  return 1 - ease((t - up - hold) / up);
}

export const DOWN_R: ArmPose = {
  upper: [0.04, -1, 0.13],
  fore: [0.2, -1, 0.05],
  hand: [0.14, -1, 0.02],
  palm: [0, 0, -1],
  grip: 0.35,
};
export const DOWN_L: ArmPose = {
  upper: [0.04, -1, -0.13],
  fore: [0.2, -1, -0.05],
  hand: [0.14, -1, -0.02],
  palm: [0, 0, 1],
  grip: 0.35,
};

/** A driver's left hand on the wheel. */
const WHEEL_L: ArmPose = {
  ...DOWN_L,
  upper: [0.6, -0.8, -0.1],
  fore: [1, -0.1, 0.1],
};

/** A driver's right arm out of the window, above the sill, palm down. */
const OUT_OF_WINDOW: ArmPose = {
  upper: [0.05, 0.3, 1],
  fore: [0.05, 0.06, 1],
  hand: [0.04, 0.04, 1],
  palm: [0, -1, 0],
  grip: 0.08,
};

/** The right arm straight up, the open palm to the traffic (`out`). */
const stopUp = (out: 1 | -1): ArmPose => ({
  upper: [out * 0.12, 1, 0.2],
  fore: [out * 0.06, 1, 0.05],
  hand: [out * 0.12, 1, 0],
  palm: [out, 0, 0],
  grip: 0.08,
});

const FRONT_CAMERA = {
  position: [0.2, 1.5, 4.5] as Vec3,
  target: [0, 1.2, 0] as Vec3,
};
const MARSHAL_CAMERA = {
  position: [0.5, 1.6, 5.4] as Vec3,
  target: [0, 1.32, 0] as Vec3,
};
const HIGH_SIGN_CAMERA = {
  position: [0.4, 1.75, 7] as Vec3,
  target: [0, 1.62, 0] as Vec3,
};
/** Behind and to the right of the car: the driver's window and arm. */
const DRIVER_CAMERA = {
  position: [3.4, 1.38, 2.4] as Vec3,
  target: [0.6, 1.2, -0.3] as Vec3,
};

/** The captured person, with a held right arm and a resting left one. */
function held(
  id: DrillArm,
  t: number,
  right: ArmPose,
  left: ArmPose = DOWN_L,
  k = 0.55,
) {
  const now = motionAt(id, t);
  const mean = motionMean(id);
  return {
    now,
    R: layered(right, now.R, mean.R, k),
    L: layered(left, now.L, mean.L, 0.35),
  };
}

export const SIGNAL_SCENES: Record<DrillArm, SignalScene> = {
  // Facing you, arm up, palm to you: stop.
  "officer-stop-front": {
    who: "officer",
    facing: 0,
    camera: FRONT_CAMERA,
    pose: (t) => {
      const { now, R, L } = held("officer-stop-front", t, stopUp(1));
      return {
        R,
        L,
        legs: now.legs,
        look: lookFrom(now.look, { headPitch: 0.05 }, 0.5),
      };
    },
  },
  // Back to you, arm up, palm back to you: stop, traffic from behind. He
  // checks over his shoulder that you have.
  "officer-stop-behind": {
    who: "officer",
    facing: Math.PI,
    camera: FRONT_CAMERA,
    pose: (t) => {
      const { now, R, L } = held("officer-stop-behind", t, stopUp(-1));
      const back = pulse((t % 5) - 1.3, 0.35, 1.6);
      return {
        R,
        L,
        legs: now.legs,
        look: lookFrom(
          now.look,
          { twist: 0.28 * back, headYaw: 1.05 * back },
          0.4,
        ),
      };
    },
  },
  // Side on, an arm to the front and one behind, palms out: both stop.
  "officer-stop-both": {
    who: "officer",
    facing: 90 * DEG,
    camera: FRONT_CAMERA,
    pose: (t) => {
      const { now, R, L } = held(
        "officer-stop-both",
        t,
        {
          upper: [1, 0.06, 0.1],
          fore: [1, 0.08, 0],
          hand: [0.35, 1, 0],
          palm: [1, 0, 0],
          grip: 0.08,
        },
        {
          upper: [-1, 0.06, -0.1],
          fore: [-1, 0.08, 0],
          hand: [-0.35, 1, 0],
          palm: [-1, 0, 0],
          grip: 0.08,
        },
        0.45,
      );
      // He looks down the road each way in turn.
      const turn = 0.5 - 0.5 * Math.cos((t * 2 * Math.PI) / 5.2);
      return {
        R,
        L: { ...L },
        legs: now.legs,
        look: lookFrom(now.look, { headYaw: -0.2 + 1.3 * turn }, 0.4),
      };
    },
  },
  // Turned a little to you: his own captured beckon, waving you on.
  "officer-come-on": {
    who: "officer",
    facing: 38 * DEG,
    camera: FRONT_CAMERA,
    pose: (t) => {
      const now = motionAt("officer-come-on", t);
      const mean = motionMean("officer-come-on");
      return {
        R: { ...now.R, grip: 0.15 },
        L: layered(DOWN_L, now.L, mean.L, 0.35),
        legs: now.legs,
        look: lookFrom(now.look, { headYaw: 0.35 }, 0.6),
      };
    },
  },
  // At the kerb, side on, the STOP sign out over the road on a slant, ready;
  // she watches the traffic coming.
  "marshal-ready": {
    who: "marshal",
    facing: 90 * DEG,
    camera: MARSHAL_CAMERA,
    pose: (t) => {
      const { now, R, L } = held(
        "marshal-ready",
        t,
        {
          upper: [0.55, -0.6, 0.3],
          fore: [0.95, 0.05, 0.05],
          hand: [0.9, 0.3, 0],
          palm: [0, 0, -1],
          grip: 1,
        },
        DOWN_L,
        0.3,
      );
      const legs = calmLegs(now.legs, 0.6);
      const look = 0.5 - 0.5 * Math.cos((t * 2 * Math.PI) / 6);
      return {
        R,
        L,
        legs,
        look: lookFrom(now.look, { headYaw: 1.0 * look - 0.15 }, 0.4),
      };
    },
    pole: () => [0.62, 0.78, 0],
  },
  // In the road, facing you, the STOP sign held up high: all stop.
  "marshal-all-stop": {
    who: "marshal",
    facing: 0,
    camera: HIGH_SIGN_CAMERA,
    pose: (t) => {
      const { now, R, L } = held(
        "marshal-all-stop",
        t,
        {
          upper: [0.35, 0.55, 0.5],
          fore: [0.2, 1, 0.12],
          hand: [0.15, 1, 0],
          palm: [0, 0, -1],
          grip: 1,
        },
        DOWN_L,
        0.3,
      );
      return {
        R,
        L,
        legs: calmLegs(now.legs, 0.6),
        look: lookFrom(now.look, {}, 0.5),
      };
    },
    pole: () => [0.04, 1, 0],
  },
  // Out of the window, palm down, moving up and down from the shoulder:
  // slowing down. The beat is the captured arm's own.
  "driver-slowing": {
    who: "driver",
    facing: Math.PI,
    camera: DRIVER_CAMERA,
    pose: (t) => {
      const now = motionAt("driver-slowing", t);
      const mean = motionMean("driver-slowing");
      const s = Math.max(
        -1,
        Math.min(1, (now.R.fore[1] - mean.R.fore[1]) * 1.6),
      );
      return {
        R: {
          upper: [0.05, 0.22 + 0.3 * s, 1],
          fore: [0.05, 0.08 + 0.4 * s, 1],
          hand: [0.05, 0.08 + 0.45 * s, 1],
          palm: [0, -1, 0],
          grip: 0.08,
        },
        L: WHEEL_L,
        look: lookFrom(now.look, { headYaw: 0.15 }, 0.3),
      };
    },
  },
  // Out of the window, straight and still: turning right.
  "driver-right": {
    who: "driver",
    facing: Math.PI,
    camera: DRIVER_CAMERA,
    pose: (t) => {
      const { now, R } = held("driver-right", t, OUT_OF_WINDOW, WHEEL_L, 0.3);
      return { R, L: WHEEL_L, look: lookFrom(now.look, {}, 0.3) };
    },
  },
  // Out of the window, the forearm turning circles: turning left. The
  // circles are the captured forearm's own.
  "driver-left": {
    who: "driver",
    facing: Math.PI,
    camera: DRIVER_CAMERA,
    pose: (t) => {
      const now = motionAt("driver-left", t);
      const mean = motionMean("driver-left");
      const d = (i: 0 | 1 | 2) => now.R.fore[i] - mean.R.fore[i];
      const fore: BodyDir = [0.05 + d(0) * 1.1, 0.25 + d(1) * 1.1, 0.75];
      return {
        R: { ...OUT_OF_WINDOW, fore, hand: fore },
        L: WHEEL_L,
        look: lookFrom(now.look, { headYaw: 0.1 }, 0.3),
      };
    },
  },
};
