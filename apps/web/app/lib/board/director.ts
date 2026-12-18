/**
 * The lessons' camera director (owner, 2026-12-04: "the camera work is very
 * important, not only to sell the driving schools but also to hook and
 * engage"). A lesson step hands the table a shot, and the table films it,
 * blended over the learner's own view of the board.
 *
 * The rule a shot keeps: a question is answered from the learner's seat,
 * so left and right never turn under them. The camera moves with purpose
 * around a question:
 * - the opening sweep of the classroom, its school banners and its board;
 * - the school's car, turned round slowly so its paint is read;
 * - chase, beside and lead shots of a car driving a route;
 * - a low hero shot when the learner gets it right;
 * - a high reveal of the whole way when they do not.
 *
 * Every change of shot is a glide, never a cut. With less motion asked for,
 * the director stands aside and the seat's view stays.
 *
 * The moves are the promo films' own (`marketing/social/film`), made for a
 * phone's lesson step. No React and no three.js, so they can be tested;
 * `board-table.tsx` places the camera with `directorFrame`.
 */
import { BOUNDS, type Box } from "@workspace/board-core/full-board";
import { dirOf, type Vec } from "@workspace/board-core/geometry";

import placed from "./shots.gen.json";

export type V3 = [number, number, number];
export type CameraPose = { at: V3; aim: V3; fov: number };

/** What a shot can see of the table, each frame. */
export type Scene = {
  /** The car on the table (the learner's, or the one playing a route). */
  car: { x: number; z: number; heading: number };
  /** The middle of the table. */
  centre: { x: number; z: number };
  /**
   * The drawing's width over its height (R3F's `state.size`, read in the
   * table's `useFrame`): shots stand back far enough for their subject to
   * fill a lesson's slot, a phone held upright or a wide screen.
   */
  aspect: number;
};

export type Shot = {
  /** A name, for tests and the analytics of what was watched. */
  name: string;
  /** Where the camera is `t` seconds into the shot. */
  move: (scene: Scene, t: number) => CameraPose;
  /** How long it runs before `then`, seconds. Left out, it holds. */
  length?: number;
  /** After `length`: the next shot, or null to glide back to the seat. */
  then?: Shot | null;
  /** Close on the car: the sun's shadows are spent on it. */
  close?: boolean;
  /**
   * How far behind its mark the camera trails, seconds (the table damps
   * toward it with `maath`'s `damp3`): an operator's lag on a moving car,
   * so a turn of the wheel never whips the picture round.
   */
  lag?: number;
  /** Start on its first frame, not glided into: the lesson's opening shot. */
  cut?: boolean;
  /**
   * Filmed by the diorama camera: the whole table with no perspective, from
   * low at the seat's side (`diorama()`). Its `move` is where a perspective
   * camera glides out to before the swap.
   */
  ortho?: boolean;
};

const DEG = Math.PI / 180;

/**
 * How far back a camera with this vertical field of view stands for a
 * subject `radius` metres round to fill the frame, at this aspect: the
 * narrower way decides.
 */
export function fitDistance(radius: number, fov: number, aspect: number) {
  const halfV = (fov * DEG) / 2;
  const halfH = Math.atan(Math.tan(halfV) * Math.max(0.2, aspect));
  return radius / Math.tan(Math.min(halfV, halfH));
}

/** A car and a little room round it, metres. */
const CAR_ROOM = 3.4;

// ---- the director --------------------------------------------------------------

/** How long a change of shot glides, seconds. */
export const GLIDE = 1.1;

const state: {
  shot: Shot | null;
  t: number;
  /** Where the glide into this shot (or back to the seat) starts. */
  from: CameraPose | null;
  /** How far through that glide, 0 to 1. */
  mix: number;
  /** The last pose filmed. */
  last: CameraPose | null;
  /** A new shot asked for since the last frame. */
  changed: boolean;
  /** This take's length has run (its end was said). */
  over: boolean;
} = {
  shot: null,
  t: 0,
  from: null,
  mix: 1,
  last: null,
  changed: false,
  over: false,
};

let wake: () => void = () => {};
/** The table hands over its "draw a frame" call. */
export function setDirectorWake(fn: () => void) {
  wake = fn;
}

/** Film this shot now, gliding from wherever the camera is. Null: the seat. */
export function direct(shot: Shot | null) {
  if (shot === state.shot) return;
  state.shot = shot;
  state.t = 0;
  state.changed = true;
  state.over = false;
  wake();
}

const listeners = new Set<(name: string) => void>();

/**
 * Hear when a shot with a `length` has played (once per take): a block
 * opens its answers when the look it asks the learner to watch is over,
 * as theory's scenes gate on being watched. With less motion asked for,
 * a shot is over as soon as it is asked for.
 */
export function onShotEnd(listener: (name: string) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The shot's length has run: say so once, then go on to its sequel. */
function over(shot: Shot) {
  if (state.over) return;
  state.over = true;
  for (const listener of [...listeners]) listener(shot.name);
}

/** The shot being filmed (its name), for blocks that wait on one. */
export function filming(): string | null {
  return state.shot?.name ?? null;
}

/** Everything back to the seat at once (a lesson closing). */
export function resetDirector() {
  Object.assign(state, {
    shot: null,
    t: 0,
    from: null,
    mix: 1,
    last: null,
    changed: false,
    over: false,
  });
}

const ease = (k: number) => {
  const c = Math.min(1, Math.max(0, k));
  return c * c * (3 - 2 * c);
};
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const lerp3 = (a: V3, b: V3, k: number): V3 => [
  lerp(a[0], b[0], k),
  lerp(a[1], b[1], k),
  lerp(a[2], b[2], k),
];
const blend = (a: CameraPose, b: CameraPose, k: number): CameraPose => ({
  at: lerp3(a.at, b.at, k),
  aim: lerp3(a.aim, b.aim, k),
  fov: lerp(a.fov, b.fov, k),
});

/**
 * The camera this frame: the shot's, glided into from the last; or the
 * seat's (`seat`, computed by the table as always), glided back to. Null
 * when the seat has the camera and nothing is gliding.
 */
export function directorFrame(
  scene: Scene,
  seat: CameraPose,
  dt: number,
  calm: boolean,
): { pose: CameraPose; close: boolean; lag: number; ortho: boolean } | null {
  if (calm) {
    // No camera moves: a shot with a length is over at once (its sequel
    // too), so nothing waits on a look that never plays.
    for (
      let guard = 0;
      guard < 8 && state.shot?.length !== undefined;
      guard += 1
    ) {
      const shot = state.shot;
      over(shot);
      if (shot.then === undefined) break;
      direct(shot.then);
    }
    state.changed = false;
    return null;
  }
  if (state.changed) {
    state.changed = false;
    // An opening shot starts on its first frame; any other glides in.
    const cut = state.shot?.cut === true;
    state.from = cut ? null : (state.last ?? seat);
    state.mix = cut ? 1 : 0;
  }
  const shot = state.shot;
  if (shot) {
    state.t += dt;
    if (shot.length !== undefined && state.t >= shot.length) {
      over(shot);
      if (shot.then !== undefined) {
        direct(shot.then);
        return directorFrame(scene, seat, 0, calm);
      }
    }
  }
  const target = shot ? shot.move(scene, state.t) : seat;
  state.mix = Math.min(1, state.mix + dt / GLIDE);
  const pose =
    state.from && state.mix < 1
      ? blend(state.from, target, ease(state.mix))
      : target;
  if (!shot && state.mix >= 1) {
    state.last = null;
    state.from = null;
    return null;
  }
  state.last = pose;
  return {
    pose,
    close: Boolean(shot?.close),
    lag: shot?.lag ?? 0,
    ortho: Boolean(shot?.ortho),
  };
}

// ---- the shots -------------------------------------------------------------------

/** The seat's side of the table: the learner stands south of it. */
const SOUTH = 0;
const outCubic = (k: number) => 1 - (1 - Math.min(1, Math.max(0, k))) ** 3;

/** A spot a camera stands at, `r` out from `p` toward `angle`, `y` up. */
const around = (p: Vec, angle: number, r: number, y: number): V3 => [
  p.x + Math.sin(angle) * r,
  y,
  p.z + Math.cos(angle) * r,
];

/** How far in from the board's edge a low camera stays, clear of the rim. */
const RIM = 3;

/** Whether a low camera here stands over the table, not beyond its rim. */
export function onTable(at: V3): boolean {
  return (
    at[0] > BOUNDS.x0 + RIM &&
    at[0] < BOUNDS.x1 - RIM &&
    at[2] > BOUNDS.z0 + RIM &&
    at[2] < BOUNDS.z1 - RIM
  );
}

const middle = (box: Box): Vec => ({
  x: (box.x0 + box.x1) / 2,
  z: (box.z0 + box.z1) / 2,
});
const sizeOf = (box: Box) => Math.max(box.x1 - box.x0, box.z1 - box.z0);

/**
 * The classroom, then the board: from high in a corner of the room (its
 * walls and the school's banners going past), round and down onto `box`,
 * ending a little to the side of the seat's view, then drifting slowly.
 * The lesson's first look at the table.
 */
export function establish(box: Box, length = 3.8): Shot {
  const p = middle(box);
  const end = Math.max(30, sizeOf(box) * 1.15);
  return {
    name: "establish",
    cut: true,
    length,
    move: (_s, t) => {
      const k = outCubic(t / length);
      const angle = lerp(1.15, 0.22, k) + Math.sin(t * 0.3) * 0.04;
      const r = lerp(230, end, k);
      const y = lerp(170, end * 0.78, outCubic((t / length) * 1.15));
      return {
        at: around(p, SOUTH + angle, r, y),
        aim: [lerp(0, p.x, k), 0, lerp(p.z - 40, p.z, k)],
        fov: lerp(52, 38, k),
      };
    },
    then: drift(box),
  };
}

/**
 * Over `box` from a little to the side of the seat, swaying slowly: the
 * board alive while a card is read. Holds until another shot.
 */
export function drift(box: Box): Shot {
  const p = middle(box);
  const r = Math.max(30, sizeOf(box) * 1.15);
  return {
    name: "drift",
    move: (_s, t) => ({
      at: around(p, SOUTH + 0.22 + Math.sin(t * 0.25) * 0.12, r, r * 0.78),
      aim: [p.x + Math.sin(t * 0.18) * 1.5, 0, p.z],
      fov: 38,
    }),
  };
}

/**
 * Once slowly round the car, low, its paint and the school's roof board
 * read from every side, the classroom behind (owner, 2026-11-21: "users
 * must really know the driving school"). Starts and ends on the seat's
 * side, then `then`.
 */
export function showcase(then: Shot | null = null, length = 5.2): Shot {
  return {
    name: "showcase",
    close: true,
    length,
    move: (s, t) => {
      const k = ease(t / length);
      const angle = SOUTH + k * Math.PI * 2;
      const rise = Math.sin(Math.PI * k);
      return {
        // Close enough for the car to fill the slot, a little closer
        // halfway round as the camera rises over the roof board.
        at: around(
          s.car,
          angle,
          fitDistance(CAR_ROOM, 34, s.aspect) * (1 - rise * 0.12),
          2.2 + rise * 2.4,
        ),
        aim: [s.car.x, 0.6, s.car.z],
        fov: 34,
      };
    },
    then,
  };
}

/** High behind the car and a little to its right, keeping up with it. */
export function chase(): Shot {
  return {
    name: "chase",
    lag: 0.45,
    move: (s) => {
      const f = dirOf(s.car.heading);
      return {
        at: [s.car.x - f.x * 14 - f.z * 4, 10, s.car.z - f.z * 14 + f.x * 4],
        aim: [s.car.x + f.x * 5, 0, s.car.z + f.z * 5],
        fov: 40,
      };
    },
  };
}

/** Low beside the car on its left, keeping pace: the lane and its lines. */
export function beside(): Shot {
  return {
    name: "beside",
    lag: 0.3,
    close: true,
    move: (s) => {
      const f = dirOf(s.car.heading);
      // Out to the side far enough for the car and its lane to fill it: on
      // its left, or its right where the left is off the table.
      const d = fitDistance(6, 40, s.aspect);
      const side = (k: 1 | -1): V3 => [
        s.car.x + k * f.z * d - f.x * 3,
        3.4,
        s.car.z - k * f.x * d - f.z * 3,
      ];
      const left = side(1);
      return {
        at: onTable(left) ? left : side(-1),
        aim: [s.car.x + f.x * 3, 0.6, s.car.z + f.z * 3],
        fov: 40,
      };
    },
  };
}

/** Ahead of the car, low, looking back at it coming. */
export function lead(): Shot {
  return {
    name: "lead",
    lag: 0.3,
    close: true,
    move: (s, t) => {
      const f = dirOf(s.car.heading);
      const d = fitDistance(6.5, 38, s.aspect);
      const at: V3 = [
        s.car.x + f.x * d - f.z * 3,
        3.6,
        s.car.z + f.z * d + f.x * 3,
      ];
      // Near the board's edge there is no table ahead to stand on: ride
      // behind instead (the lag glides the change).
      if (!onTable(at)) return chase().move(s, t);
      return { at, aim: [s.car.x, 0.8, s.car.z], fov: 38 };
    },
  };
}

/**
 * Up over the roundabout, turning slowly round it: every lane and every
 * way out at once, from every side (a car going round, the ways painted).
 */
export function roundabout(speed = 0.12): Shot {
  return {
    name: "roundabout",
    move: (s, t) => ({
      // Close enough that a car going round reads as a car, the whole ring
      // still in the frame (it is 22 m across the outer lane).
      at: around(
        { x: 0, z: 0 },
        SOUTH + 0.35 + t * speed,
        fitDistance(15, 40, s.aspect) * 0.8,
        fitDistance(15, 40, s.aspect) * 0.7,
      ),
      aim: [0, 0, 0],
      fov: 40,
    }),
  };
}

/**
 * The car home: low in front of it, an arc from one side of its nose to
 * the other, the school's paint catching the light. The reward.
 */
export function hero(length = 4): Shot {
  return {
    name: "hero",
    close: true,
    length,
    move: (s, t) => {
      const k = ease(t / length);
      const f = dirOf(s.car.heading);
      const r = fitDistance(CAR_ROOM, 34, s.aspect) * 1.05;
      // From in front where the table is there; a car home at the board's
      // edge (most routes end there) is filmed from behind instead, over
      // its roof board, never from beyond the table's rim.
      const front = Math.atan2(f.x, f.z);
      const ahead = onTable(around(s.car, front, r, 0))
        ? front
        : front + Math.PI;
      const angle = ahead + lerp(0.75, -0.75, k);
      return {
        at: around(s.car, angle, r, 2.4),
        aim: [s.car.x, 0.7, s.car.z],
        fov: 34,
      };
    },
    then: null,
  };
}

/**
 * A picture, not a move: the camera held where it is put, from the first
 * frame (the board's cover still, `/tools/og?card=board-3d&shot=cover`).
 */
export function still(pose: CameraPose): Shot {
  return { name: "still", cut: true, close: true, move: () => pose };
}

/**
 * The board's cover: low beside the school's car on the roundabout, the
 * car big in the front three-quarters, the island and the cars waiting
 * behind it, and the classroom beyond the table. `angle` is round the car
 * from its nose (degrees, to its left is positive), `dist` and `height` in
 * metres, `aim` how far the look leans from the car to the island (0 to 1).
 */
export function coverPose(
  car: { x: number; z: number; heading: number },
  {
    angle = 62,
    dist = 8,
    height = 2.5,
    aim = 0.5,
    fov = 34,
  }: {
    angle?: number;
    dist?: number;
    height?: number;
    aim?: number;
    fov?: number;
  } = {},
): CameraPose {
  const f = dirOf(car.heading);
  const nose = Math.atan2(f.x, f.z);
  const a = nose + (angle * Math.PI) / 180;
  return {
    at: around(car, a, dist, height),
    aim: [car.x * (1 - aim), 0.6, car.z * (1 - aim)],
    fov,
  };
}

/**
 * The whole table as a model on a shelf: no perspective, from low at the
 * seat's side (never straight down), for "see the whole route". The table
 * swaps to its diorama camera for it (`ortho`); `move` is where the
 * perspective view glides out to first, so the swap does not pop.
 */
export function diorama(length?: number, then?: Shot | null): Shot {
  return {
    name: "diorama",
    ortho: true,
    length,
    then,
    move: (s) => {
      const d = fitDistance(110, 32, s.aspect);
      const up = (35 * Math.PI) / 180;
      return {
        at: [s.centre.x, d * Math.sin(up), s.centre.z + d * Math.cos(up)],
        aim: [s.centre.x, 0, s.centre.z],
        fov: 32,
      };
    },
  };
}

/**
 * Straight down over these points from high, a slow crane in: the whole
 * way at once, where it went and where it should have gone.
 */
export function reveal(
  points: readonly Vec[],
  {
    length,
    then,
  }: {
    /** Held this long, then `then`. Left out, it holds. */
    length?: number;
    then?: Shot | null;
  } = {},
): Shot {
  const xs = points.map((p) => p.x);
  const zs = points.map((p) => p.z);
  const p = {
    x: (Math.min(...xs) + Math.max(...xs)) / 2,
    z: (Math.min(...zs) + Math.max(...zs)) / 2,
  };
  const span = Math.max(
    40,
    Math.max(...xs) - Math.min(...xs),
    (Math.max(...zs) - Math.min(...zs)) * 1.3,
  );
  return {
    name: "reveal",
    length,
    then,
    move: (_s, t) => {
      const k = outCubic(t / 2.2);
      const h = lerp(span * 1.9, span * 1.35, k);
      return {
        at: [p.x, h, p.z + h * 0.32],
        aim: [p.x, 0, p.z],
        fov: 40,
      };
    },
  };
}

/** Down onto one spot of the board, from the seat's side: found it. */
export function pushIn(at: Vec, length = 1.8): Shot {
  return {
    name: "pushIn",
    move: (_s, t) => {
      const k = outCubic(t / length);
      const r = lerp(34, 15, k);
      return {
        at: around(at, SOUTH + 0.18 * k, r, r * 0.85),
        aim: [at.x, 0, at.z],
        fov: 38,
      };
    },
  };
}

// ---- shots placed by hand (`/tools/shots`) --------------------------------------

/** One moment of a placed shot: where the camera is `t` seconds in. */
export type ShotKey = { t: number; at: V3; aim: V3; fov: number };
export type PlacedShots = { shots: Record<string, { keys: ShotKey[] }> };

const isV3 = (value: unknown): value is V3 =>
  Array.isArray(value) &&
  value.length === 3 &&
  value.every((n) => typeof n === "number");

/** The shots file, checked: a key that is not a camera pose is left out. */
export function readPlaced(raw: unknown): PlacedShots {
  const out: PlacedShots = { shots: {} };
  if (typeof raw !== "object" || raw === null || !("shots" in raw)) return out;
  const shots: unknown = raw.shots;
  if (typeof shots !== "object" || shots === null) return out;
  for (const [name, shot] of Object.entries(shots)) {
    const keys: unknown =
      typeof shot === "object" && shot !== null && "keys" in shot
        ? shot.keys
        : null;
    if (!Array.isArray(keys)) continue;
    const good = keys.filter(
      (key): key is ShotKey =>
        typeof key === "object" &&
        key !== null &&
        typeof key.t === "number" &&
        isV3(key.at) &&
        isV3(key.aim) &&
        typeof key.fov === "number",
    );
    if (good.length) {
      out.shots[name] = { keys: [...good].sort((a, b) => a.t - b.t) };
    }
  }
  return out;
}

const PLACED = readPlaced(placed);

/** Where a placed shot's camera is `t` seconds in, eased between its keys. */
export function poseOfKeys(keys: readonly ShotKey[], t: number): CameraPose {
  const first = keys[0];
  if (!first) return { at: [0, 100, 100], aim: [0, 0, 0], fov: 38 };
  if (t <= first.t) return { at: first.at, aim: first.aim, fov: first.fov };
  for (let i = 1; i < keys.length; i += 1) {
    const b = keys[i]!;
    if (t <= b.t) {
      const a = keys[i - 1]!;
      const k = ease((t - a.t) / Math.max(1e-6, b.t - a.t));
      return blend(a, b, k);
    }
  }
  const last = keys[keys.length - 1]!;
  return { at: last.at, aim: last.aim, fov: last.fov };
}

/**
 * A shot placed by hand in the shot editor and saved to `shots.gen.json`,
 * by name: its keys played in time, then `then`. Null when there is no
 * such shot.
 */
export function placedShot(
  name: string,
  then: Shot | null = null,
  shots: PlacedShots = PLACED,
): Shot | null {
  const keys = shots.shots[name]?.keys;
  if (!keys?.length) return null;
  const length = keys[keys.length - 1]!.t;
  return {
    name,
    length: length > 0 ? length : undefined,
    then: length > 0 ? then : undefined,
    move: (_s, t) => poseOfKeys(keys, t),
  };
}

/** The names of the shots placed by hand. */
export function placedNames(shots: PlacedShots = PLACED): string[] {
  return Object.keys(shots.shots);
}
