/**
 * "Watch your drive": the drive, recorded as it happened, played back from
 * the board's cameras (owner, 2026-12-04: "all matters cameras, be
 * creative"), the share moment after a finished level.
 *
 * Recording only, never physics again: after each physics step the drive's
 * poses go into a ring buffer (`recordSteps` in `runtime.ts`, called from
 * `useAfterPhysicsStep`), 30 a second, the last two minutes kept. Playing
 * back reads them, smoothly between frames, and the table draws the cars
 * there with the physics held still.
 *
 * The cameras are the director's own shot math (`director.ts`), cut like a
 * broadcast: a low chase behind the car, a post cam at the kerb it passes,
 * a diorama sweep of the whole board, and a hero shot at the finish with
 * the school's banner on the wall behind the car, so the replay sells the
 * school's paint. No React and no three.js: the tests read it as it is.
 */
import type { OtherPose } from "@workspace/board-3d/physics";
import { WALLS } from "@workspace/board-3d/room-plan";
import type { CarState } from "@workspace/board-core/car";
import { dirOf, wrapPi } from "@workspace/board-core/geometry";

import {
  type CameraPose,
  diorama,
  direct,
  fitDistance,
  onTable,
  type Shot,
  type V3,
} from "./director";

/** Frames kept a second, and how long the buffer reaches back. */
export const REPLAY_HZ = 30;
const KEEP_SECONDS = 120;
/** Floats per frame for the learner's car: x, z, heading, steer, speed. */
const CAR_FLOATS = 5;

export type Replay = {
  /** Other cars recorded each frame. */
  others: number;
  /** Floats per frame. */
  stride: number;
  capacity: number;
  data: Float32Array;
  /** The next slot to write, and how many frames are kept. */
  head: number;
  count: number;
};

export function createReplay(others: number, seconds = KEEP_SECONDS): Replay {
  const stride = CAR_FLOATS + others * 3;
  const capacity = Math.max(2, Math.ceil(seconds * REPLAY_HZ));
  return {
    others,
    stride,
    capacity,
    data: new Float32Array(capacity * stride),
    head: 0,
    count: 0,
  };
}

/** Keep one frame. The oldest goes once the buffer is full. */
export function recordFrame(
  replay: Replay,
  car: Pick<CarState, "x" | "z" | "heading" | "steer" | "speed">,
  others: readonly OtherPose[],
): void {
  const at = replay.head * replay.stride;
  const d = replay.data;
  d[at] = car.x;
  d[at + 1] = car.z;
  d[at + 2] = car.heading;
  d[at + 3] = car.steer;
  d[at + 4] = car.speed;
  for (let i = 0; i < replay.others; i += 1) {
    const pose = others[i];
    const o = at + CAR_FLOATS + i * 3;
    d[o] = pose?.x ?? 0;
    d[o + 1] = pose?.z ?? 0;
    d[o + 2] = pose?.heading ?? 0;
  }
  replay.head = (replay.head + 1) % replay.capacity;
  replay.count = Math.min(replay.capacity, replay.count + 1);
}

/** How long the recording runs, seconds. */
export function replaySeconds(replay: Replay): number {
  return Math.max(0, (replay.count - 1) / REPLAY_HZ);
}

/** The slot of the `i`th frame kept, oldest first. */
function slot(replay: Replay, i: number): number {
  const first =
    (replay.head - replay.count + replay.capacity) % replay.capacity;
  return ((first + i) % replay.capacity) * replay.stride;
}

export type ReplayPose = {
  car: { x: number; z: number; heading: number; steer: number; speed: number };
  others: OtherPose[];
};

export function emptyPose(others: number): ReplayPose {
  return {
    car: { x: 0, z: 0, heading: 0, steer: 0, speed: 0 },
    others: Array.from({ length: others }, () => ({ x: 0, z: 0, heading: 0 })),
  };
}

/** Where everything was `t` seconds in, between the two frames round it. */
export function sampleReplay(
  replay: Replay,
  t: number,
  out: ReplayPose,
): ReplayPose {
  if (replay.count === 0) return out;
  const f = Math.min(replay.count - 1, Math.max(0, t * REPLAY_HZ));
  const i = Math.floor(f);
  const k = f - i;
  const a = slot(replay, i);
  const b = slot(replay, Math.min(replay.count - 1, i + 1));
  const d = replay.data;
  const mix = (x: number, y: number) => x + (y - x) * k;
  const turn = (x: number, y: number) => x + wrapPi(y - x) * k;
  out.car.x = mix(d[a]!, d[b]!);
  out.car.z = mix(d[a + 1]!, d[b + 1]!);
  out.car.heading = turn(d[a + 2]!, d[b + 2]!);
  out.car.steer = mix(d[a + 3]!, d[b + 3]!);
  out.car.speed = mix(d[a + 4]!, d[b + 4]!);
  for (let n = 0; n < replay.others; n += 1) {
    const pose = (out.others[n] ??= { x: 0, z: 0, heading: 0 });
    const o = CAR_FLOATS + n * 3;
    pose.x = mix(d[a + o]!, d[b + o]!);
    pose.z = mix(d[a + o + 1]!, d[b + o + 1]!);
    pose.heading = turn(d[a + o + 2]!, d[b + o + 2]!);
  }
  return out;
}

// ---- the broadcast: shots cut from the director's math ------------------------

const around = (
  p: { x: number; z: number },
  angle: number,
  r: number,
  y: number,
): V3 => [p.x + Math.sin(angle) * r, y, p.z + Math.cos(angle) * r];

/** Low behind the car, close, keeping pace: the road coming at it. */
export function lowChase(): Shot {
  return {
    name: "lowChase",
    lag: 0.35,
    close: true,
    move: (s) => {
      const f = dirOf(s.car.heading);
      return {
        at: [s.car.x - f.x * 7.5, 2.1, s.car.z - f.z * 7.5],
        aim: [s.car.x + f.x * 6, 0.6, s.car.z + f.z * 6],
        fov: 42,
      };
    },
  };
}

/**
 * A camera on a post at the kerb, low, the car driving past it: it stands
 * beside where the car will be `at` seconds into the replay and turns to
 * follow it.
 */
export function postCam(spot: { x: number; z: number; heading: number }): Shot {
  const f = dirOf(spot.heading);
  // To the car's left of its way, a lane and a kerb out, a little ahead.
  const side = (k: 1 | -1): V3 => [
    spot.x + k * f.z * 6.5 + f.x * 5,
    1.4,
    spot.z - k * f.x * 6.5 + f.z * 5,
  ];
  const left = side(1);
  const at = onTable(left) ? left : side(-1);
  return {
    name: "postCam",
    lag: 0.15,
    close: true,
    move: (s) => ({ at, aim: [s.car.x, 0.7, s.car.z], fov: 36 }),
  };
}

/**
 * The car home, low, from the side away from the nearest classroom wall,
 * so the school's banner hangs on the wall behind it in the picture.
 */
export function heroWithBanner(length = 4): Shot {
  return {
    name: "heroBanner",
    close: true,
    length,
    move: (s, t) => {
      // The banner nearest the car: every wall carries one, at its middle.
      let wall = WALLS[0]!;
      let best = Infinity;
      for (const one of WALLS) {
        const d = Math.hypot(
          one.x + s.centre.x - s.car.x,
          one.z + s.centre.z - s.car.z,
        );
        if (d < best) {
          best = d;
          wall = one;
        }
      }
      const banner = { x: wall.x + s.centre.x, z: wall.z + s.centre.z };
      // From the far side of the car, looking past it at the banner.
      const toBanner = Math.atan2(banner.x - s.car.x, banner.z - s.car.z);
      const r = fitDistance(3.4, 34, s.aspect) * 1.1;
      const k = Math.min(1, Math.max(0, t / length));
      const swing = (k - 0.5) * 0.7;
      let at = around(s.car, toBanner + Math.PI + swing, r, 1.5);
      // Never from beyond the table's rim: from the banner's side then.
      if (!onTable(at)) at = around(s.car, toBanner + swing * 0.5, r, 1.8);
      return { at, aim: [s.car.x, 0.9, s.car.z], fov: 34 };
    },
    then: null,
  };
}

/**
 * The whole broadcast for a drive this long: a low chase off the line, the
 * post cam where the drive is two thirds done, a diorama sweep of the whole
 * board, then the hero at the finish (held on the last frame).
 */
export function broadcast(replay: Replay, rate = 1): Shot {
  const length = replaySeconds(replay) / rate;
  const pose = emptyPose(replay.others);
  const spot = sampleReplay(replay, replaySeconds(replay) * 0.66, pose).car;
  const post = postCam({ ...spot });
  const sweep = Math.min(3, Math.max(1.5, length * 0.15));
  const chaseFor = Math.max(1, length * 0.45);
  const postFor = Math.max(1, length - chaseFor - sweep);
  const hero = heroWithBanner(HERO_HOLD);
  const wide = diorama(sweep, hero);
  return {
    ...lowChase(),
    cut: true,
    length: chaseFor,
    then: { ...post, length: postFor, then: wide },
  };
}

/** How long the hero holds on the car at the finish, seconds. */
export const HERO_HOLD = 3.5;

// ---- playing back --------------------------------------------------------------

/** The drive the learner just finished, kept for "Watch your drive". */
export const lastDrive: { replay: Replay | null } = { replay: null };

/** A replay playing on the table now (read every frame, never through React). */
export const playing: {
  replay: Replay | null;
  t: number;
  rate: number;
  pose: ReplayPose;
} = { replay: null, t: 0, rate: 1, pose: emptyPose(0) };

const listeners = new Set<() => void>();
/** Hear a replay start and end (the page's "Watching" bar). */
export function subscribeReplay(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export function isReplaying(): boolean {
  return playing.replay !== null;
}
const tell = () => listeners.forEach((listener) => listener());

/**
 * Play a recording from its start. Long drives play faster, so the whole
 * broadcast stays about twenty seconds.
 */
export function playReplay(replay: Replay): void {
  playing.replay = replay;
  playing.t = 0;
  playing.rate = Math.max(1, replaySeconds(replay) / 20);
  playing.pose = emptyPose(replay.others);
  tell();
}

export function stopReplay(): void {
  if (!playing.replay) return;
  playing.replay = null;
  // The camera glides back to the seat.
  direct(null);
  tell();
}

/**
 * "Watch your drive": the last drive, from the broadcast's cameras. False
 * when there is no drive to watch.
 */
export function watchDrive(): boolean {
  const replay = lastDrive.replay;
  if (!replay || replay.count < 2) return false;
  playReplay(replay);
  direct(broadcast(replay, playing.rate));
  return true;
}

/**
 * The replay's frame: on by `dt` seconds. Returns where everything is now,
 * or null when nothing plays. It ends by itself once the hero has held.
 */
export function replayFrame(dt: number): ReplayPose | null {
  const replay = playing.replay;
  if (!replay) return null;
  playing.t += dt * playing.rate;
  const end = replaySeconds(replay);
  sampleReplay(replay, Math.min(end, playing.t), playing.pose);
  if (playing.t > end + HERO_HOLD * playing.rate) stopReplay();
  return playing.pose;
}

/** A pose for tests and the shot editor: the camera a shot puts where. */
export function poseAt(
  shot: Shot,
  car: { x: number; z: number; heading: number },
  t: number,
  aspect = 0.6,
): CameraPose {
  return shot.move({ car, centre: { x: 9.2, z: -43.65 }, aspect }, t);
}
