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
/**
 * A done story's rest before each replay's cut (s): the livery beat, a
 * look round your car in the school's paint (owner, 2026-12-05).
 */
export const LIVERY_BEAT = 4.5;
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
  const at = heroAt(base, car, view, -0.55 + turn, TILT, AT);
  lookFrom(at, TARGET.set(car.x, 0.7, car.z), out);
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
 * Where the camera stands for a close look at your car (the opening's, the
 * end loop's and the livery beat's one framing of it): far enough to frame
 * the car with a margin, `turn` radians round from the way the scene's own
 * camera sees it, `tilt` up. Writes `out` and returns it.
 */
function heroAt(
  base: Pose,
  car: { x: number; z: number },
  view: { aspect: number; halfV: number },
  turn: number,
  tilt: number,
  out: THREE.Vector3,
): THREE.Vector3 {
  const tanV = Math.tan(view.halfV);
  const tanH = tanV * Math.max(0.1, view.aspect);
  const dist = Math.max(FRAME_DEEP / (2 * tanV), FRAME_ACROSS / (2 * tanH));
  const toCamera = Math.atan2(base.position.z - car.z, base.position.x - car.x);
  const angle = toCamera + turn;
  return out.set(
    car.x + Math.cos(angle) * dist * Math.cos(tilt),
    0.7 + dist * Math.sin(tilt),
    car.z + Math.sin(angle) * dist * Math.cos(tilt),
  );
}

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
  const target = TARGET.set(car.x, 0.7, car.z);
  const round = easeInOut((t - SHOW.hold) / SHOW.round);
  const tilt = TILT_FROM + (TILT_TO - TILT_FROM) * round;
  const close = heroAt(base, car, view, -DRIFT + DRIFT * 0.8 * round, tilt, AT);
  const away = easeInOut((t - SHOW.hold - SHOW.round) / SHOW.out);
  const at = close.lerp(base.position, away);
  const looking = target.lerp(aim, smooth(away * 1.15));
  lookFrom(at, looking, out);
  out.quaternion.slerp(base.quaternion, away);
  return out;
}

/**
 * The end loop (owner, 2026-12-05: "we just don't want it to end abruptly
 * … a loop when it ends but also keep subtly promoting the liveries"): a
 * scene the learner is done with never stands still. Round and round, the
 * camera eases from the scene's framing in to your car, drifts slowly
 * round it in the school's paint, eases back out, and sways a little over
 * the whole scene. No words: the paint sells it. Seconds.
 */
const SHOWROOM = { in: 2.5, round: 6.5, out: 2.5, wide: 4.5 } as const;
export const SHOWROOM_SECONDS =
  SHOWROOM.in + SHOWROOM.round + SHOWROOM.out + SHOWROOM.wide;
/** Where the drift round your car starts and ends (radians from the framing's side). */
const ROUND_FROM = -0.7;
const ROUND_TO = 0.7;
const ROUND_TILT_FROM = (8 * Math.PI) / 180;
const ROUND_TILT_TO = (14 * Math.PI) / 180;
/** The sway over the whole scene: how far round (radians), and its period with no car (s). */
const SWAY = 0.08;
const SWAY_ALONE = 0.2;
export const SWAY_SECONDS = 12;

const TURN = new THREE.Quaternion();
/**
 * The framing turned `angle` radians round the upright through what it
 * looks at: exactly the framing at 0.
 */
function swayed(base: Pose, angle: number, out: Pose): Pose {
  const aim = aimOf(base, AIM);
  TURN.setFromAxisAngle(UP, angle);
  out.position.copy(base.position).sub(aim).applyQuaternion(TURN).add(aim);
  out.quaternion.copy(TURN).multiply(base.quaternion);
  return out;
}

/** One way and back, `u` 0 to 1, still at both ends: 0 to 1 to 0. */
const there = (u: number) => (1 - Math.cos(2 * Math.PI * clamp01(u))) / 2;

/**
 * From the framing in to the car (`k` 0 to 1): position along a straight
 * line, looking at a point that slides from what the framing looks at to
 * the car; exactly the framing at 0, exactly on the car at 1.
 */
function inToCar(
  base: Pose,
  close: THREE.Vector3,
  car: { x: number; z: number },
  k: number,
  out: Pose,
): Pose {
  const aim = aimOf(base, AIM);
  const at = FROM.copy(base.position).lerp(close, k);
  const looking = aim.lerp(TARGET.set(car.x, 0.7, car.z), smooth(k * 1.15));
  lookFrom(at, looking, AIMED);
  out.position.copy(at);
  out.quaternion.copy(base.quaternion).slerp(AIMED.quaternion, k);
  return out;
}

/**
 * The camera `t` seconds into the end loop (any `t`: it repeats). Every
 * cycle starts and ends on the framing (`base`) exactly and never jumps.
 * With no car of yours, only the sway, one way then the other. Pure, for
 * the test.
 */
export function showroomShot(
  t: number,
  base: Pose,
  car: { x: number; z: number } | null,
  view: { aspect: number; halfV: number },
  out: Pose,
): Pose {
  const time = Math.max(0, t);
  if (!car) {
    const n = Math.floor(time / SWAY_SECONDS);
    const side = n % 2 === 0 ? 1 : -1;
    const u = (time - n * SWAY_SECONDS) / SWAY_SECONDS;
    return swayed(base, side * SWAY_ALONE * there(u), out);
  }
  const n = Math.floor(time / SHOWROOM_SECONDS);
  let c = time - n * SHOWROOM_SECONDS;
  const tilt = (r: number) =>
    ROUND_TILT_FROM + (ROUND_TILT_TO - ROUND_TILT_FROM) * r;
  if (c < SHOWROOM.in) {
    const close = heroAt(base, car, view, ROUND_FROM, tilt(0), AT);
    return inToCar(base, close, car, easeInOut(c / SHOWROOM.in), out);
  }
  c -= SHOWROOM.in;
  if (c < SHOWROOM.round) {
    const r = easeInOut(c / SHOWROOM.round);
    const at = heroAt(
      base,
      car,
      view,
      ROUND_FROM + (ROUND_TO - ROUND_FROM) * r,
      tilt(r),
      AT,
    );
    lookFrom(at, TARGET.set(car.x, 0.7, car.z), out);
    return out;
  }
  c -= SHOWROOM.round;
  if (c < SHOWROOM.out) {
    const close = heroAt(base, car, view, ROUND_TO, tilt(1), AT);
    return inToCar(base, close, car, 1 - easeInOut(c / SHOWROOM.out), out);
  }
  c -= SHOWROOM.out;
  // Over the whole scene, one way on even cycles and the other on odd.
  const side = n % 2 === 0 ? 1 : -1;
  return swayed(base, side * SWAY * there(c / SHOWROOM.wide), out);
}

/**
 * The livery beat (`k` 0 to 1 over `LIVERY_BEAT`): a done story's last
 * frame held while the camera goes in to your car and starts round it,
 * gathering speed into the replay's cut (which opens close on the car).
 * Exactly the framing at 0. Pure, for the test.
 */
export function liveryBeat(
  k: number,
  base: Pose,
  car: { x: number; z: number },
  view: { aspect: number; halfV: number },
  out: Pose,
): Pose {
  const IN = 0.4;
  const kk = clamp01(k);
  if (kk < IN) {
    const close = heroAt(base, car, view, ROUND_FROM, ROUND_TILT_FROM, AT);
    return inToCar(base, close, car, easeInOut(kk / IN), out);
  }
  // Still at first, then faster and faster into the cut.
  const u = (kk - IN) / (1 - IN);
  const r = 1 - Math.cos((Math.PI / 2) * u);
  const at = heroAt(
    base,
    car,
    view,
    ROUND_FROM + 0.8 * r,
    ROUND_TILT_FROM + (ROUND_TILT_TO - ROUND_TILT_FROM) * r,
    AT,
  );
  lookFrom(at, TARGET.set(car.x, 0.7, car.z), out);
  return out;
}
