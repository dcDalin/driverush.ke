/**
 * The board's idle reel (owner, 2026-12-05: "when the board is idle, do
 * some subtle livery promotion with camera movement", then "mix up the
 * camera angles … show the car in different angles, maybe show the wall
 * liveries … be creative with it as it's super predictable"). A drive left
 * alone (`IDLE_AFTER` in `showcase.ts`) plays rounds of short shots of the
 * learner's car in its school's paint, each round a new draw:
 *
 *  - **drift**: three-quarter on, a slow drift round the car;
 *  - **hero**: low at its nose, an arc from one headlamp to the other;
 *  - **track**: down its side from tail to nose, as a car advert does;
 *  - **roof**: high over it, the school's roof board read from above;
 *  - **banner**: low behind the car, the school's banner on the classroom
 *    wall filling the picture beyond it, pushing slowly in;
 *  - **crane**: from high over the table down to the car.
 *
 * A round glides in from the seat's view, plays two or three of them (never
 * the same twice running) with a glide round the car between each, glides
 * back out and rests on the seat's view. Every shot stands over the table
 * (never beyond its rim) and rises over any car standing in the way, as the
 * opening turn does. Pure numbers, so it can be tested; `table/view.tsx`
 * blends it over the seat's view.
 */
import { onWall, WALL_ITEMS, WALLS } from "@workspace/board-3d/room-plan";
import { BOUNDS } from "@workspace/board-core/full-board";
import { dirOf } from "@workspace/board-core/geometry";

import { overCars, overFrame, type Standing } from "./showcase";

export type V = { x: number; y: number; z: number };

/** What a shot can see: the car standing, and the shape of the picture. */
export type ReelScene = {
  car: { x: number; z: number; heading: number };
  /** The learner's side of the table (the seat's angle, radians). */
  seatAngle: number;
  aspect: number;
  /** The other vehicles standing on the table. */
  cars?: readonly Standing[];
  /** The table's frame: its outer edge and its top. */
  frame?: { x0: number; x1: number; z0: number; z1: number; top: number };
};

/**
 * Where a shot has the camera, round the car: `angle` (as the seat's:
 * `sin` along x, `cos` along z), `dist` out on the flat, `height` above the
 * table; what it looks at; its field of view (degrees).
 */
export type Orbit = {
  angle: number;
  dist: number;
  height: number;
  aim: V;
  fov: number;
};

type Shot = {
  name: ShotName;
  /** Seconds. */
  length: number;
  /** Whether it can be filmed here (it stands over the table, clear). */
  fits: (s: ReelScene, side: 1 | -1) => boolean;
  /** The camera `u` (0 to 1) of the way through. */
  at: (s: ReelScene, u: number, side: 1 | -1) => Orbit;
};

export const SHOT_NAMES = [
  "drift",
  "hero",
  "track",
  "roof",
  "banner",
  "crane",
] as const;
export type ShotName = (typeof SHOT_NAMES)[number];

/** A round: in from the seat, the shots and the glides, out, a rest (s). */
export const IN = 2.4;
/** A glide between shots: longer the further it goes round, out or up. */
const GLIDE = 1.4;
export const OUT = 2.4;
export const REST = 4;

/** How far in from the board's edge a camera stays, clear of the frame. */
const RIM = 3;
const CAR_TOP = 0.6;
const DEG = Math.PI / 180;
const CX = (BOUNDS.x0 + BOUNDS.x1) / 2;
const CZ = (BOUNDS.z0 + BOUNDS.z1) / 2;

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const easeInOut = (t: number) => (1 - Math.cos(Math.PI * clamp01(t))) / 2;
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/** How far back a camera with this field of view stands for the car to fill it. */
function framing(fov: number, aspect: number, across = 5.6, deep = 4) {
  const tanV = Math.tan((fov * DEG) / 2);
  const tanH = tanV * Math.max(0.1, aspect);
  return Math.max(deep / (2 * tanV), across / (2 * tanH));
}

/** The car's nose, as an angle round it (the seat's sense). */
const noseOf = (s: ReelScene) => {
  const f = dirOf(s.car.heading);
  return Math.atan2(f.x, f.z);
};

/** The spot `dist` out from the car at `angle`, on the flat. */
const spot = (s: ReelScene, angle: number, dist: number) => ({
  x: s.car.x + Math.sin(angle) * dist,
  z: s.car.z + Math.cos(angle) * dist,
});

/** Whether a spot is over the board, in from its rim. */
export function overTable(p: { x: number; z: number }): boolean {
  return (
    p.x > BOUNDS.x0 + RIM &&
    p.x < BOUNDS.x1 - RIM &&
    p.z > BOUNDS.z0 + RIM &&
    p.z < BOUNDS.z1 - RIM
  );
}

/** Whether a low camera here stands clear of every car on the table. */
function clear(s: ReelScene, p: { x: number; z: number }, room = 3.2) {
  return !(s.cars ?? []).some((c) => Math.hypot(c.x - p.x, c.z - p.z) < room);
}

/** Every point of an arc round the car over the table and clear. */
function arcFits(
  s: ReelScene,
  from: number,
  to: number,
  dist: number,
  low: boolean,
) {
  for (let k = 0; k <= 1.0001; k += 0.125) {
    const p = spot(s, lerp(from, to, k), dist);
    if (!overTable(p)) return false;
    if (low && !clear(s, p)) return false;
  }
  return true;
}

const carAim = (s: ReelScene, y = CAR_TOP): V => ({
  x: s.car.x,
  y,
  z: s.car.z,
});

/** The school's banners, where they hang in the table's frame of reference. */
export const BANNERS: readonly V[] = WALL_ITEMS.filter(
  (item) => item.kind === "banner",
).map((item) => {
  const wall = WALLS.find((w) => w.id === item.wall)!;
  const p = onWall(wall, item.along, 0);
  return { x: CX + p.x, y: item.y, z: CZ + p.z };
});

/** The banners behind the car from a camera that can stand there, nearest first. */
function bannerFor(s: ReelScene, dist: number): V | null {
  const fits = BANNERS.map((b) => ({
    b,
    away: Math.hypot(b.x - s.car.x, b.z - s.car.z),
    angle: Math.atan2(b.x - s.car.x, b.z - s.car.z) + Math.PI,
  }))
    .filter(
      ({ angle }) =>
        arcFits(s, angle - 0.12, angle + 0.12, dist * 1.25, true) &&
        arcFits(s, angle - 0.12, angle + 0.12, dist * 0.95, true),
    )
    .sort((a, b) => a.away - b.away);
  return fits[0]?.b ?? null;
}

const SHOTS: Record<ShotName, Shot> = {
  drift: {
    name: "drift",
    length: 6.5,
    fits: (s) => {
      const d = framing(34, s.aspect);
      return arcFits(s, s.seatAngle - 0.8, s.seatAngle + 0.8, d, false);
    },
    at: (s, u, side) => {
      const d = framing(34, s.aspect);
      const r = easeInOut(u);
      return {
        angle: s.seatAngle + side * lerp(-0.8, 0.8, r),
        dist: d,
        height:
          CAR_TOP + d * Math.tan(lerp(10, 17, Math.sin(Math.PI * r)) * DEG),
        aim: carAim(s),
        fov: 34,
      };
    },
  },
  hero: {
    name: "hero",
    length: 6,
    fits: (s) => {
      const d = framing(30, s.aspect) * 0.95;
      const nose = noseOf(s);
      return arcFits(s, nose - 0.6, nose + 0.6, d, true);
    },
    at: (s, u, side) => {
      const d = framing(30, s.aspect) * 0.95;
      return {
        angle: noseOf(s) + side * lerp(0.6, -0.6, easeInOut(u)),
        dist: d,
        // Low, a little under the roof: the car looks bigger than life.
        height: 1.1,
        aim: carAim(s, 0.9),
        fov: 30,
      };
    },
  },
  track: {
    name: "track",
    length: 6,
    fits: (s, side) => {
      const d = framing(32, s.aspect) * 0.8;
      const flank = noseOf(s) + side * (Math.PI / 2);
      return arcFits(s, flank - side * 0.7, flank + side * 0.7, d, true);
    },
    at: (s, u, side) => {
      const d = framing(32, s.aspect) * 0.8;
      const flank = noseOf(s) + side * (Math.PI / 2);
      const r = easeInOut(u);
      const f = dirOf(s.car.heading);
      // From its tail along to its nose, the look sliding with it.
      const along = lerp(-1.4, 1.4, r);
      return {
        angle: flank + side * lerp(-0.7, 0.7, r),
        dist: d,
        height: 1.5,
        aim: { x: s.car.x + f.x * along, y: 0.7, z: s.car.z + f.z * along },
        fov: 32,
      };
    },
  },
  roof: {
    name: "roof",
    length: 6,
    fits: (s) => {
      const d = framing(30, s.aspect) * 0.62;
      return arcFits(s, s.seatAngle - 0.5, s.seatAngle + 0.5, d, false);
    },
    at: (s, u, side) => {
      const d = framing(30, s.aspect) * 0.62;
      return {
        angle: s.seatAngle + side * lerp(-0.5, 0.5, easeInOut(u)),
        dist: d,
        // High over the roof board, the car's paint below it.
        height: 1.6 + d * Math.tan(44 * DEG),
        aim: carAim(s, 1.6),
        fov: 30,
      };
    },
  },
  banner: {
    name: "banner",
    length: 7,
    fits: (s) => bannerFor(s, framing(34, s.aspect)) !== null,
    at: (s, u, side) => {
      const d = framing(34, s.aspect);
      const b = bannerFor(s, d) ?? carAim(s);
      const toBanner = Math.atan2(b.x - s.car.x, b.z - s.car.z);
      const r = easeInOut(u);
      // Low behind the car, the banner beyond it; pushing slowly in, a
      // touch round. The look rests between the car and the banner, so
      // both are in the picture.
      const dist = lerp(d * 1.25, d * 0.95, r);
      const ahead = 40;
      // The look lifts from the car to the banner beyond it once the
      // camera is behind the car, and comes back down to it at the end:
      // the glides either side only ever look at the car.
      const lift = easeInOut(u / 0.3) * (1 - easeInOut((u - 0.8) / 0.2));
      const far = {
        x: s.car.x + Math.sin(toBanner) * ahead,
        y: 3.2,
        z: s.car.z + Math.cos(toBanner) * ahead,
      };
      return {
        angle: toBanner + Math.PI + side * lerp(-0.12, 0.12, r),
        dist,
        height: 2.2,
        aim: {
          x: lerp(s.car.x, far.x, lift),
          y: lerp(0.8, far.y, lift),
          z: lerp(s.car.z, far.z, lift),
        },
        fov: 34,
      };
    },
  },
  crane: {
    name: "crane",
    length: 6,
    fits: (s) => {
      const d = framing(34, s.aspect);
      return arcFits(s, s.seatAngle - 0.5, s.seatAngle + 0.5, d * 2.4, false);
    },
    at: (s, u, side) => {
      const d = framing(34, s.aspect);
      const r = easeInOut(u);
      return {
        angle: s.seatAngle + side * lerp(0.5, -0.2, r),
        dist: lerp(d * 2.4, d * 1.05, r),
        height: lerp(d * 2.2, CAR_TOP + d * Math.tan(12 * DEG), r),
        aim: carAim(s),
        fov: lerp(40, 34, r),
      };
    },
  },
};

/** A number from 0 to 1 for each seed and step, the same every time. */
function rand(seed: number, n: number) {
  const x = Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

type Take = { shot: Shot; side: 1 | -1 };
type Round = {
  takes: Take[];
  /** Each glide's length (s), from a take to the next. */
  glides: number[];
  length: number;
};

/**
 * The rounds for this scene, drawn from `seed`: two or three shots each,
 * never one twice in a row, only those that fit where the car stands.
 */
export function planReel(
  s: ReelScene,
  seed: number,
  rounds = 6,
): { rounds: Round[]; length: number } {
  const out: Round[] = [];
  let last: ShotName | null = null;
  let n = 0;
  for (let i = 0; i < rounds; i += 1) {
    const count = rand(seed, n++) < 0.5 ? 2 : 3;
    const takes: Take[] = [];
    for (let j = 0; j < count; j += 1) {
      const side: 1 | -1 = rand(seed, n++) < 0.5 ? 1 : -1;
      const options = SHOT_NAMES.filter(
        (name) => name !== last && SHOTS[name].fits(s, side),
      );
      if (!options.length) break;
      const name = options[Math.floor(rand(seed, n++) * options.length)]!;
      takes.push({ shot: SHOTS[name], side });
      last = name;
    }
    if (!takes.length) takes.push({ shot: SHOTS.drift, side: 1 });
    const glides = takes.slice(1).map((next, j) => {
      const take = takes[j]!;
      return glideLength(
        take.shot.at(s, 1, take.side),
        next.shot.at(s, 0, next.side),
      );
    });
    const length =
      IN +
      takes.reduce((sum, t) => sum + t.shot.length, 0) +
      glides.reduce((sum, g) => sum + g, 0) +
      OUT +
      REST;
    out.push({ takes, glides, length });
  }
  return { rounds: out, length: out.reduce((a, r) => a + r.length, 0) };
}

/** The shortest way round from one angle to another. */
function turnTo(a: number, b: number) {
  return Math.atan2(Math.sin(b - a), Math.cos(b - a));
}

/** How long a glide takes: slow enough to read, however far it goes. */
function glideLength(a: Orbit, b: Orbit): number {
  return (
    GLIDE +
    0.75 * Math.abs(turnTo(a.angle, b.angle)) +
    0.9 * Math.abs(Math.log(b.dist / a.dist)) +
    0.12 * Math.abs(b.height - a.height)
  );
}

/**
 * Round the car from one framing to another: never through it, and
 * looking at the car on the way, so it never leaves the picture.
 */
function between(
  a: Orbit,
  b: Orbit,
  k: number,
  car: { x: number; z: number },
): Orbit {
  // The look: off the last shot's onto the car, held on it, then onto
  // the next shot's as the camera arrives.
  const onCar: V = { x: car.x, y: 0.8, z: car.z };
  const mix = (p: V, q: V, w: number): V => ({
    x: lerp(p.x, q.x, w),
    y: lerp(p.y, q.y, w),
    z: lerp(p.z, q.z, w),
  });
  const aim =
    k < 0.3
      ? mix(a.aim, onCar, easeInOut(k / 0.3))
      : k > 0.75
        ? mix(onCar, b.aim, easeInOut((k - 0.75) / 0.25))
        : onCar;
  return {
    angle: a.angle + turnTo(a.angle, b.angle) * k,
    dist: Math.pow(a.dist, 1 - k) * Math.pow(b.dist, k),
    height: lerp(a.height, b.height, k),
    aim,
    fov: lerp(a.fov, b.fov, k),
  };
}

export type ReelPose = {
  /** How much of the camera is the reel's: 0 the seat's view, 1 all reel. */
  weight: number;
  at: V;
  aim: V;
  fov: number;
  /** The shot on screen, "glide" between two (for tests, and what was watched). */
  name: ShotName | "glide" | null;
};

/** Where an orbit puts the camera, risen over cars in the way and the frame. */
function place(s: ReelScene, o: Orbit): V {
  let height = o.height;
  if (s.cars?.length) {
    const need = overCars(s.car, o.angle, o.dist, s.cars);
    height = Math.max(height, CAR_TOP + o.dist * Math.tan(need));
  }
  if (s.frame) {
    height = Math.max(
      height,
      CAR_TOP + overFrame(s.car, o.angle, o.dist, s.frame),
    );
  }
  const p = spot(s, o.angle, o.dist);
  return { x: p.x, y: height, z: p.z };
}

/**
 * The reel `t` seconds in (it repeats after its last round). Its `weight`
 * is 0 on the seat's view at the start and end of every round.
 */
export function reelPose(
  t: number,
  s: ReelScene,
  plan: { rounds: Round[]; length: number },
): ReelPose {
  let c = Math.max(0, t) % Math.max(1, plan.length);
  let round = plan.rounds[0]!;
  for (const r of plan.rounds) {
    round = r;
    if (c < r.length) break;
    c -= r.length;
  }
  const { takes } = round;
  const first = takes[0]!;
  const lastTake = takes[takes.length - 1]!;
  let orbit: Orbit;
  let weight = 1;
  let name: ReelPose["name"] = null;
  if (c < IN) {
    weight = easeInOut(c / IN);
    orbit = first.shot.at(s, 0, first.side);
    name = first.shot.name;
  } else {
    c -= IN;
    orbit = lastTake.shot.at(s, 1, lastTake.side);
    let found = false;
    for (let i = 0; i < takes.length && !found; i += 1) {
      const take = takes[i]!;
      if (c < take.shot.length) {
        orbit = take.shot.at(s, c / take.shot.length, take.side);
        name = take.shot.name;
        found = true;
        break;
      }
      c -= take.shot.length;
      const next = takes[i + 1];
      const glide = round.glides[i] ?? 0;
      if (next) {
        if (c < glide) {
          orbit = between(
            take.shot.at(s, 1, take.side),
            next.shot.at(s, 0, next.side),
            easeInOut(c / glide),
            s.car,
          );
          name = "glide";
          found = true;
          break;
        }
        c -= glide;
      }
    }
    if (!found) {
      // Out to the seat's view, then the rest on it.
      weight = c < OUT ? 1 - easeInOut(c / OUT) : 0;
      name = weight > 0 ? lastTake.shot.name : null;
    }
  }
  return { weight, at: place(s, orbit), aim: orbit.aim, fov: orbit.fov, name };
}
