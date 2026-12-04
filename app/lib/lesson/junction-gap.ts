/**
 * The gap task in the junction scene (lesson 1.1): a strip of traffic loops
 * along the near lane, coming from your right, and the learner presses Go.
 * The picture is a CSS animation of the strip; this is the same strip as
 * numbers, so the press is judged on where the traffic really was.
 */
import { judgedAt } from "./reaction";
import { KIND, METRE } from "./sim/drive";
import type { Key, Track } from "./sim/track";

export const CONVOY = [
  { at: 0, kind: "car" },
  { at: 90, kind: "matatu" },
  { at: 175, kind: "car" },
  { at: 620, kind: "boda" },
  { at: 690, kind: "matatu" },
] as const;

/** The strip's length (px); it loops, so one copy follows another. */
export const STRIP = 900;
/** px a second */
export const SPEED = 110;
export const PERIOD = STRIP / SPEED;
/**
 * Where the strip starts: the first car already on the road in the picture,
 * so the learner sees traffic coming from the first moment (nothing that
 * counts is ever out of sight).
 */
export const ENTRY_X = 300;
/**
 * A vehicle between these, coming left, is too close to pull out: from the
 * side road's left edge to two seconds away (110 units a second). All of it
 * is inside the picture, so a learner is judged only on what they can see.
 */
export const DANGER = { from: 112, to: 335 } as const;

export function convoyXs(seconds: number): number[] {
  const moved = (seconds % PERIOD) * SPEED;
  return CONVOY.flatMap((v) => [
    ENTRY_X + v.at - moved,
    ENTRY_X + v.at + STRIP - moved,
  ]);
}

export function gapIsSafe(seconds: number): boolean {
  return !convoyXs(seconds).some((x) => x > DANGER.from && x < DANGER.to);
}

/** Where the side road meets the near lane (your car's middle). */
const MOUTH_X = 151;

/**
 * After a press at `seconds` that was too soon: how long after it the
 * nearest vehicle goes past the side road's mouth, where the car that
 * pulled out stops (the near miss). Never before the car gets there.
 */
export function closestPass(seconds: number): number {
  const passes = convoyXs(seconds)
    .filter((x) => x > DANGER.from && x < DANGER.to + SPEED)
    .map((x) => (x - MOUTH_X) / SPEED);
  const first = passes.length ? Math.min(...passes) : 0;
  return Math.min(2.4, Math.max(0.8, first));
}

/**
 * A press of Go at `seconds` into the strip's own animation: safe now, or
 * a reaction time ago (`reaction.ts`).
 */
export function judgeGo(seconds: number) {
  return judgedAt(seconds, gapIsSafe);
}

/** The first moment from `from` (s) the gap stays safe for a beat. */
export function nextSafe(from: number): number {
  for (let t = from; t < from + PERIOD * 2; t += 0.05) {
    if (gapIsSafe(t) && gapIsSafe(t + 0.25) && gapIsSafe(t + 0.5)) return t;
  }
  return from;
}

/** A vehicle of the strip once Go was pressed: its kind, lane and track. */
export type Follower = {
  /** Which of `CONVOY` it is (its look), and which copy of the strip. */
  index: number;
  kind: (typeof CONVOY)[number]["kind"];
  y: number;
  track: Track;
};

/** Where each kind rides across the near lane (units). */
export const CONVOY_Y = { car: 129, matatu: 129, boda: 122 } as const;

/** The convoy's lane, the side nearest you (units): what pulling out enters. */
const LANE_EDGE = 141;

function sampleTrack(track: Track, t: number): Key {
  if (t <= track[0]!.t) return track[0]!;
  for (let i = 1; i < track.length; i += 1) {
    const b = track[i]!;
    if (t <= b.t) {
      const a = track[i - 1]!;
      const f = (t - a.t) / Math.max(b.t - a.t, 1e-6);
      return {
        t,
        x: a.x + (b.x - a.x) * f,
        y: a.y + (b.y - a.y) * f,
        r: (a.r ?? 0) + ((b.r ?? 0) - (a.r ?? 0)) * f,
      };
    }
  }
  return track.at(-1)!;
}

/**
 * The strip after the press, worked out a little at a time as your car's
 * track is written (a run played live): `advance(you, t)` moves everyone on
 * to `t` seconds on the scene's clock, reading your car only up to then.
 * `followers` are the strip's vehicles, their tracks growing.
 */
export function convoyStepper(
  pressedAt: number,
  options: { join: boolean },
): { followers: Follower[]; advance: (you: Track, to: number) => void } {
  const moved = (((pressedAt % PERIOD) + PERIOD) % PERIOD) * SPEED;
  const metre = METRE;
  const free = SPEED / metre;
  type Car = {
    index: number;
    kind: (typeof CONVOY)[number]["kind"];
    half: number;
    x: number;
    v: number;
    accel: number;
    keys: Key[];
  };
  const cars: Car[] = [];
  // Enough copies of the strip for a minute's driving after the press.
  const seconds = 60;
  CONVOY.forEach((v, index) => {
    const half = (KIND[v.kind].length * metre) / 2;
    // Its middle now, where the looped strip draws it (-300 to 600).
    const x0 =
      -300 +
      ((((ENTRY_X + v.at + half - moved + 300) % STRIP) + STRIP) % STRIP);
    for (let copy = 0; copy * STRIP < seconds * SPEED + 900; copy += 1) {
      const x = x0 + copy * STRIP;
      cars.push({
        index,
        kind: v.kind,
        half,
        x,
        v: free,
        accel: KIND[v.kind].accel,
        // Before the press: the strip's straight line, from where it was
        // at the start to where it is at the press (so the picture before
        // the press is there before the rest is worked out).
        keys: [
          { t: 0, x: x + SPEED * pressedAt, y: CONVOY_Y[v.kind], r: 180 },
          ...(pressedAt > 0
            ? [{ t: pressedAt, x, y: CONVOY_Y[v.kind], r: 180 }]
            : []),
        ],
      });
    }
  });
  const youHalf = { l: KIND.car.length / 2, w: KIND.car.breadth / 2 };
  const dt = 1 / 30;
  let youWas: Key | null = null;
  let step = 0;
  const followers: Follower[] = cars.map((car) => ({
    index: car.index,
    kind: car.kind,
    y: CONVOY_Y[car.kind],
    track: car.keys,
  }));
  const advance = (you: Track, to: number) => {
    if (!you.length) return;
    for (; pressedAt + step * dt <= to; step += 1) {
      const t = pressedAt + step * dt;
      const me = sampleTrack(you, t);
      const heading = ((me.r ?? 0) * Math.PI) / 180;
      // How far your car reaches across and along the road (m).
      const reachY =
        Math.abs(Math.sin(heading)) * youHalf.l +
        Math.abs(Math.cos(heading)) * youHalf.w;
      const reachX =
        Math.abs(Math.cos(heading)) * youHalf.l +
        Math.abs(Math.sin(heading)) * youHalf.w;
      const inLane = me.y / metre - reachY < LANE_EDGE / metre;
      const youSpeed = youWas ? Math.abs(me.x - youWas.x) / metre / dt : 0;
      youWas = me;
      const blocking = options.join || inLane;
      // Front first (they go left: the smallest x leads).
      cars.sort((a, b) => a.x - b.x);
      for (let i = 0; i < cars.length; i += 1) {
        const car = cars[i]!;
        const front = car.x / metre - car.half / metre;
        let gap = Infinity;
        let leaderV = free;
        const ahead = cars[i - 1];
        if (ahead) {
          gap = front - (ahead.x + ahead.half) / metre;
          leaderV = ahead.v;
        }
        const yourRear = me.x / metre + reachX;
        if (blocking && yourRear < front + 0.5) {
          const toYou = front - yourRear;
          if (toYou < gap) {
            gap = toYou;
            leaderV = youSpeed;
          }
        }
        // The Intelligent Driver Model (Treiber, 2000).
        const s0 = 2;
        const headway = 1.2;
        const comfort = 3;
        const wanted =
          s0 +
          Math.max(
            0,
            car.v * headway +
              (car.v * (car.v - leaderV)) /
                (2 * Math.sqrt(car.accel * comfort)),
          );
        let a =
          car.accel *
          (1 - (car.v / free) ** 4 - (gap > 0 ? (wanted / gap) ** 2 : 100));
        a = Math.max(-8, a);
        car.v = Math.max(0, car.v + a * dt);
        let x = car.x - car.v * metre * dt;
        // Never into what is in front, whatever the model says: its front
        // stays 0.6 m behind the leader's rear (or where it is, if closer).
        if (gap !== Infinity) {
          const leaderRear = car.x - car.half - gap * metre;
          const least = leaderRear + 0.6 * metre + car.half;
          if (x < least) {
            x = Math.min(car.x, least);
            car.v = Math.min(car.v, leaderV);
          }
        }
        car.x = x;
        // Where it is a step on.
        car.keys.push({ t: t + dt, x, y: CONVOY_Y[car.kind], r: 180 });
      }
    }
  };
  return { followers, advance };
}

/**
 * The strip from the moment Go was pressed (`pressedAt`, s on the scene's
 * clock), driving as people do instead of looping blind: each vehicle
 * follows the one in front with the Intelligent Driver Model (the same the
 * physics' drivers use), and your car (`you`, its track on the same clock)
 * is in front of them from when it is in their lane, or, when you `join`,
 * from the press (they see you pull out and ease off). So nothing is ever
 * drawn through your car, or through each other.
 *
 * Before the press the tracks are the strip's own straight line, so the
 * picture does not change at the press.
 */
export function convoyAfter(
  pressedAt: number,
  you: Track,
  options: { join: boolean; seconds?: number },
): Follower[] {
  const convoy = convoyStepper(pressedAt, options);
  convoy.advance(you, pressedAt + (options.seconds ?? 60));
  return convoy.followers;
}
