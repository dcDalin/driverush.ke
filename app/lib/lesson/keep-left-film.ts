/**
 * The keep-left film (`<KeepLeft>`, lesson 1.4) in 3D: the overtaking
 * scene's two-way country road (`world3d/overtake-world.tsx`), the camera
 * riding along with a slow lorry, everyone keeping left (owner, 2026-12-04:
 * "3d scenes with our assets … smooth looping … seamless and infinite").
 *
 * One cycle, `PERIOD` seconds, and then exactly the same again: your car
 * (the school's) waits behind the lorry while a matatu comes by in its own
 * half, pulls out once the road ahead is clear, passes and comes back to
 * the left, and goes on ahead; a boda keeps to the left edge and pulls in
 * at a stage; a car and a boda come the other way; the next car arrives
 * behind the lorry. Each actor's trip is shorter than the cycle and starts
 * and ends out of sight, and the roadside repeats every `STRIP`, so the
 * cycle's end is its start: the loop has no seam.
 *
 * In the scene's units (`METRE`), as the overtaking scene: the road runs
 * along x, your lane (heading right) is the upper one (`MINE`), the
 * oncoming lane the lower (`THEIRS`). Each trip is laid out in the picture
 * (what the camera, riding at `ROAD_SPEED`, sees) and put on the road that
 * stands: world x is picture x plus `ROAD_SPEED` times the moment.
 */
import { ROAD_SPEED } from "./overtake";
import type { ActorKind } from "./sim/drive";
import type { Key, Track } from "./sim/track";

/** The roadside repeats this often (units): the choose scene's strip. */
export const STRIP = 312;
/** One cycle (s): three strips at the road's speed. */
export const PERIOD = (3 * STRIP) / ROAD_SPEED;

export const MINE = 57;
export const THEIRS = 103;
const MIDDLE = 80;
/** Your side's left edge, where a boda keeps. */
const EDGE = 44;
/** Off the road on the far verge, at a boda stage. */
const VERGE = 27;

/** The lorry's middle in the picture (it stands there: you ride with it). */
export const LORRY_X = 190;
/** Where your car waits behind it (its middle). */
const WAIT_X = 88;

const smooth = (t: number) => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};

type Spot = { x: number; y: number };
/** Where a trip is `u` seconds in, in the picture, or null once it is over. */
type Trip = {
  id: string;
  kind: ActorKind;
  /** When in the cycle it starts (s): its first moment is out of sight. */
  start: number;
  /** How long it is (s), under a cycle. */
  length: number;
  /** Where it is (picture units; `t` the cycle's moment, for the roadside). */
  at: (u: number, t: number) => Spot;
};

/** Through keys `[u, value]`, eased between each pair. */
function through(keys: readonly (readonly [number, number])[], u: number) {
  const first = keys[0]!;
  if (u <= first[0]) return first[1];
  for (let i = 1; i < keys.length; i += 1) {
    const a = keys[i - 1]!;
    const b = keys[i]!;
    if (u <= b[0])
      return a[1] + (b[1] - a[1]) * smooth((u - a[0]) / (b[0] - a[0]));
  }
  return keys[keys.length - 1]![1];
}

/** Steady between keys (no easing), for speeds that hold. */
function steady(keys: readonly (readonly [number, number])[], u: number) {
  const first = keys[0]!;
  if (u <= first[0]) return first[1];
  for (let i = 1; i < keys.length; i += 1) {
    const a = keys[i - 1]!;
    const b = keys[i]!;
    if (u <= b[0]) return a[1] + ((b[1] - a[1]) * (u - a[0])) / (b[0] - a[0]);
  }
  return keys[keys.length - 1]![1];
}

/**
 * Your car's trip: up behind the lorry, a wait while the matatu comes by,
 * out once the road ahead is clear, past, back to the left, and away.
 */
const YOU_X: readonly (readonly [number, number])[] = [
  [0, -140],
  [2, WAIT_X],
  [6, WAIT_X],
  [6.4, 110],
  [6.8, 138],
  [8.2, 252],
  [8.6, 282],
  [9, 312],
  [10.6, 540],
];
const YOU_Y: readonly (readonly [number, number])[] = [
  [6, MINE],
  [6.4, MIDDLE],
  [6.8, THEIRS],
  [8.2, THEIRS],
  [8.6, MIDDLE],
  [9, MINE],
];

/** Oncoming: in at the far end, out at the near, at a steady speed. */
function oncoming(speed: number): (u: number) => Spot {
  return (u) => ({ x: 480 - speed * u, y: THEIRS });
}

/**
 * The boda on your side: in from ahead (slower than the lorry), keeping to
 * the left edge, then in to a stage on the verge, where it stands as the
 * road goes by. Its stand is a spot of the roadside (every strip, 228 in).
 */
function bodaAt(): (u: number, t: number) => Spot {
  return (u, t) => {
    // Where it came in, on the road that stands, this cycle or the last.
    const t0 = t - u;
    const enter = 470 + ROAD_SPEED * t0;
    const ride = 2.6;
    const turn = 1.2;
    const stand = enter + 170;
    const world =
      u <= ride
        ? enter + 50 * u
        : u <= ride + turn
          ? enter + 130 + 40 * smooth((u - ride) / turn)
          : stand;
    const y =
      u <= ride
        ? EDGE
        : u <= ride + turn
          ? EDGE + (VERGE - EDGE) * smooth((u - ride) / turn)
          : VERGE;
    return { x: world - ROAD_SPEED * t, y };
  };
}

const BODA_START = 2.65;

const TRIPS: readonly Trip[] = [
  {
    id: "you",
    kind: "car",
    // Waiting behind the lorry when the film starts (3 s into its trip).
    start: PERIOD - 3,
    length: 10.6,
    at: (u) => ({ x: steadyOrEased(u), y: through(YOU_Y, u) }),
  },
  {
    id: "matatu",
    kind: "matatu",
    start: PERIOD - 0.5,
    length: 3.2,
    at: oncoming(180),
  },
  {
    id: "oncoming-car",
    kind: "car",
    start: 6,
    length: 3.3,
    at: oncoming(170),
  },
  {
    id: "oncoming-boda",
    kind: "boda",
    start: 9,
    length: 2.8,
    at: oncoming(200),
  },
  {
    id: "boda",
    kind: "boda",
    start: BODA_START,
    length: 8.7,
    at: bodaAt(),
  },
];

/** Your car's x: eased into its wait and out of the pass, steady between. */
function steadyOrEased(u: number) {
  if (u <= 2 || (u >= 6 && u <= 6.8)) return through(YOU_X, u);
  return steady(YOU_X, u);
}

/** How long a trip is out of sight at each end (s): it comes in and goes. */
const OUT = 0.08;

/** A trip's track over one cycle, on the road that stands (30 keys a s). */
function trackOf(trip: Trip): Track {
  const keys: Key[] = [];
  const n = Math.round(PERIOD * 30);
  for (let i = 0; i <= n; i += 1) {
    const t = (i / n) * PERIOD;
    let u = (t - trip.start) % PERIOD;
    if (u < 0) u += PERIOD;
    const over = u > trip.length;
    const spot = trip.at(Math.min(u, trip.length), t);
    // Which way it faces: the way it goes (in the picture plus the road's
    // own speed, as the world sees it), held when it stands.
    const ahead = trip.at(Math.min(u + 0.05, trip.length), t + 0.05);
    const dx = ahead.x + ROAD_SPEED * 0.05 - spot.x;
    const dy = ahead.y - spot.y;
    const moving = Math.hypot(dx, dy) > 0.2;
    const r = moving
      ? (Math.atan2(dy, dx) * 180) / Math.PI
      : (keys[keys.length - 1]?.r ?? (trip.at(0, t).x > 240 ? 180 : 0));
    keys.push({
      t: Math.round(t * 1000) / 1000,
      x: Math.round((spot.x + ROAD_SPEED * t) * 100) / 100,
      y: Math.round(spot.y * 100) / 100,
      r: Math.round(r * 10) / 10,
      o: over || u < OUT ? 0 : 1,
    });
  }
  return keys;
}

export type FilmActor = { id: string; kind: ActorKind; track: Track };

/** Everyone in the film but the lorry, each on its own track. */
export const FILM: readonly FilmActor[] = TRIPS.map((trip) => ({
  id: trip.id,
  kind: trip.kind,
  track: trackOf(trip),
}));

/** The lorry: standing in the picture, so going along with the road. */
export const LORRY_TRACK: Track = [
  { t: 0, x: LORRY_X, y: MINE, r: 0 },
  { t: PERIOD, x: LORRY_X + ROAD_SPEED * PERIOD, y: MINE, r: 0 },
];

/** The film's moments (s into the cycle): what it teaches, and when. */
export const FILM_MOMENTS = {
  /** The matatu goes by your car in its own half while you wait. */
  oncoming: 1.6,
  /** Out, now the road ahead is clear. */
  out: 3.1,
  /** Back to the left once past. */
  back: 5.7,
} as const;

/**
 * Your car's indicators (s into the cycle): right before it pulls out,
 * left before it comes back in (each a manoeuvre: mirror, then signal).
 */
export const FILM_SIGNALS = [
  { side: "right", from: 1.6, to: 3.6 },
  { side: "left", from: 4.7, to: 6.0 },
] as const;
