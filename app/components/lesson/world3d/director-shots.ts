/**
 * The director's shots (`director.tsx`), as plain maths: when a move holds
 * the camera, and where the camera stands and looks for each. Pure, so the
 * tests can check every frame of a move.
 */
import * as THREE from "three";

/** Something worth a closer look: when, and on whom (cast ids). */
export type Beat = {
  at: number;
  focus: readonly string[];
  /** 0 to 1: how far in (a crash 1, a teaching moment less). */
  strength: number;
  /** A crash: the camera shakes as it lands. */
  jolt?: boolean;
};

/** The opening on your car: held, then out (s). */
const OPEN_HOLD = 0.3;
const OPEN_OUT = 1.5;
/** A moment: in before it, held after, then back (s). */
const LEAD = 0.9;
const HOLD = 0.9;
const BACK = 1.1;
/** How far in a moment goes (of the way to it), and never nearer (m). */
const PUSH = 0.5;
const NEAREST = 7;
/** On a loop's last frame: how far in, over the rest (of the way). */
export const REST_PUSH = 0.18;
export const REST = 1.4;
/** What the opening frames (m): your car with a margin. */
const FRAME_ACROSS = 6.6;
const FRAME_DEEP = 4.6;
const TILT = (12 * Math.PI) / 180;

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
export const smooth = (t: number) => {
  const k = clamp01(t);
  return k * k * (3 - 2 * k);
};

/** How much a beat holds the camera, `t` seconds into the run (0 to 1). */
export function beatWeight(beat: Beat, t: number): number {
  const d = t - beat.at;
  if (d < -LEAD || d > HOLD + BACK) return 0;
  if (d < 0) return smooth((d + LEAD) / LEAD);
  if (d <= HOLD) return 1;
  return 1 - smooth((d - HOLD) / BACK);
}

/** How close the opening still is on your car, `take` seconds in (0 to 1). */
export function openingWeight(take: number): number {
  if (take <= OPEN_HOLD) return 1;
  return 1 - smooth((take - OPEN_HOLD) / OPEN_OUT);
}

export type Pose = { position: THREE.Vector3; quaternion: THREE.Quaternion };

const UP = new THREE.Vector3(0, 1, 0);
const look = new THREE.Matrix4();
/**
 * Scratch for the shots below: they run every frame, so they reuse these
 * instead of making new vectors (`docs/3d.md`, rule 4). Each function is
 * done with them before it returns.
 */
const ALONG = new THREE.Vector3();
const AT = new THREE.Vector3();
const TARGET = new THREE.Vector3();
const AIM = new THREE.Vector3();
const FROM = new THREE.Vector3();
const AIMED: Pose = {
  position: new THREE.Vector3(),
  quaternion: new THREE.Quaternion(),
};

export function lookFrom(at: THREE.Vector3, target: THREE.Vector3, out: Pose) {
  out.position.copy(at);
  look.lookAt(at, target, UP);
  out.quaternion.setFromRotationMatrix(look);
}

const FORWARD = new THREE.Vector3();
/** What a camera looks at: where its line of sight meets the road (car height). */
export function aimOf(camera: Pose, out: THREE.Vector3): THREE.Vector3 {
  FORWARD.set(0, 0, -1).applyQuaternion(camera.quaternion);
  const drop = camera.position.y - 0.7;
  const along = FORWARD.y < -0.05 ? drop / -FORWARD.y : 30;
  return out.copy(camera.position).addScaledVector(FORWARD, along);
}

/**
 * The camera pushed in on `focus` from `base`, by `k` of the way (`PUSH`
 * at most, never nearer than `NEAREST`), turned to look at it. Pure, for
 * the test.
 */
export function pushedIn(
  base: Pose,
  focus: THREE.Vector3,
  k: number,
  out: Pose,
): Pose {
  const along = ALONG.copy(focus).sub(base.position);
  const dist = along.length();
  const room = Math.max(0, dist - NEAREST);
  const move = Math.min(room, dist * PUSH * k);
  const at = AT.copy(base.position).addScaledVector(along.normalize(), move);
  lookFrom(at, focus, AIMED);
  out.position.copy(at);
  out.quaternion.copy(base.quaternion).slerp(AIMED.quaternion, k);
  return out;
}

/**
 * Close on your car (`car`: metres, and its heading), from a little to
 * its side of the way the scene's camera looks: the opening's first frame.
 * Pure, for the test.
 */
export function onYourCar(
  base: Pose,
  car: { x: number; z: number },
  view: { aspect: number; halfV: number },
  turn: number,
  out: Pose,
): Pose {
  const tanV = Math.tan(view.halfV);
  const tanH = tanV * Math.max(0.1, view.aspect);
  const dist = Math.max(FRAME_DEEP / (2 * tanV), FRAME_ACROSS / (2 * tanH));
  const toCamera = Math.atan2(base.position.z - car.z, base.position.x - car.x);
  const angle = toCamera - 0.55 + turn;
  const target = TARGET.set(car.x, 0.7, car.z);
  const at = AT.set(
    car.x + Math.cos(angle) * dist * Math.cos(TILT),
    0.7 + dist * Math.sin(TILT),
    car.z + Math.sin(angle) * dist * Math.cos(TILT),
  );
  lookFrom(at, target, out);
  return out;
}

/**
 * The opening on your car (owner, 2026-12-04: "locking into the car before
 * showing it all … paramount that we sell the driving schools"): a beat
 * close on it, a slow drift round it, then out to the scene. Seconds.
 */
const SHOW = { hold: 0.6, round: 1.9, out: 1.3 } as const;
export const OPENING_SECONDS = SHOW.hold + SHOW.round + SHOW.out;
/** How far round the car the drift goes (radians), and its tilt. */
const DRIFT = 1.1;
const TILT_FROM = (8 * Math.PI) / 180;
const TILT_TO = (16 * Math.PI) / 180;
/** The opening with no car of yours: a crane down into the shot (s). */
export const CRANE_SECONDS = 2.2;

const easeInOut = (t: number) => (1 - Math.cos(Math.PI * clamp01(t))) / 2;

/**
 * The camera `t` seconds into a scene's opening, landing exactly on the
 * scene's framing (`base`) at its end. With `car` (metres): close on your
 * car, round it, then out, always looking at a point that slides from the
 * car to what the framing looks at, so the car stays in the picture. With
 * none: down from higher, further back and a little round, onto the shot.
 * Pure, for the test.
 */
export function openingShot(
  t: number,
  base: Pose,
  car: { x: number; z: number } | null,
  view: { aspect: number; halfV: number },
  out: Pose,
): Pose {
  const aim = aimOf(base, AIM);
  if (!car) {
    const k = easeInOut(t / CRANE_SECONDS);
    const from = FROM.copy(base.position).sub(aim);
    from.applyAxisAngle(UP, 0.4);
    from.multiplyScalar(1.35);
    from.y *= 1.25;
    const at = AT.copy(aim).add(from).lerp(base.position, k);
    lookFrom(at, aim, out);
    out.quaternion.slerp(base.quaternion, k);
    return out;
  }
  const tanV = Math.tan(view.halfV);
  const tanH = tanV * Math.max(0.1, view.aspect);
  const dist = Math.max(FRAME_DEEP / (2 * tanV), FRAME_ACROSS / (2 * tanH));
  const target = TARGET.set(car.x, 0.7, car.z);
  const toCamera = Math.atan2(base.position.z - car.z, base.position.x - car.x);
  const round = easeInOut((t - SHOW.hold) / SHOW.round);
  const angle = toCamera - DRIFT + DRIFT * 0.8 * round;
  const tilt = TILT_FROM + (TILT_TO - TILT_FROM) * round;
  const close = AT.set(
    car.x + Math.cos(angle) * dist * Math.cos(tilt),
    0.7 + dist * Math.sin(tilt),
    car.z + Math.sin(angle) * dist * Math.cos(tilt),
  );
  const away = easeInOut((t - SHOW.hold - SHOW.round) / SHOW.out);
  const at = close.lerp(base.position, away);
  const looking = target.lerp(aim, smooth(away * 1.15));
  lookFrom(at, looking, out);
  out.quaternion.slerp(base.quaternion, away);
  return out;
}
