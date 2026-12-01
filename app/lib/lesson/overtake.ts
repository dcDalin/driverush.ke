/**
 * The overtaking task (lesson 1.4): your car follows a slow lorry along a
 * two-way road while the centre line and the oncoming traffic go by, and the
 * learner presses Overtake. The picture is two strips moving left (the line,
 * and the oncoming lane); this is the same road as numbers, so the press is
 * judged on what was really beside and ahead of the car.
 *
 * Everything is in the scene's own units (a 400-wide picture) and seconds
 * into the loop.
 */
import { judgedAt } from "./reaction";

export const PERIOD = 15;

/** How fast the road goes by under you, and how fast oncoming traffic closes. */
export const ROAD_SPEED = 80;
export const ONCOMING_SPEED = 220;

/** One loop of each strip. */
export const LINE_STRIP = ROAD_SPEED * PERIOD;
export const ONCOMING_STRIP = ONCOMING_SPEED * PERIOD;

/** The picture's width: what the driver can see of the road ahead. */
export const VIEW = 400;

/** Your car and the lorry sit still in the picture (you are both moving). */
export const CAR = { rear: 73, front: 107 } as const;
export const LORRY = { rear: 159, front: 221 } as const;

/** How long the pass takes, and so how much more line goes by during it. */
export const PASS_SECONDS = 1.5;

/**
 * The centre line along its strip: where it is broken. Everywhere else it
 * is continuous.
 */
export const BROKEN: readonly { from: number; to: number }[] = [
  { from: 200, to: 520 },
  { from: 640, to: 1100 },
];

/** Oncoming vehicles: how far along their strip each one's front is. */
export const ONCOMING = [
  { at: 350, kind: "matatu" },
  { at: 520, kind: "car" },
  { at: 1000, kind: "boda" },
  { at: 2700, kind: "car" },
] as const;

/** Where on the line's strip a point of the picture is, `seconds` in. */
function onStrip(x: number, seconds: number): number {
  const s = (x + ROAD_SPEED * seconds) % LINE_STRIP;
  return s < 0 ? s + LINE_STRIP : s;
}

function brokenAt(strip: number): boolean {
  return BROKEN.some((b) => strip >= b.from && strip < b.to);
}

/** Is the line broken all the way between two points of the picture? */
export function brokenBetween(from: number, to: number, seconds: number) {
  const a = onStrip(from, seconds);
  const length = to - from;
  return BROKEN.some((b) => a >= b.from && a + length <= b.to);
}

/** Where each oncoming vehicle's front is in the picture, `seconds` in. */
export function oncomingXs(seconds: number): number[] {
  const moved = (seconds % PERIOD) * ONCOMING_SPEED;
  return ONCOMING.flatMap((v) => [
    VIEW + v.at - moved,
    VIEW + v.at + ONCOMING_STRIP - moved,
  ]);
}

/** An oncoming vehicle anywhere from beside you to the far end of the view. */
export function roadClear(seconds: number): boolean {
  return !oncomingXs(seconds).some((x) => x > 60 && x < VIEW + 30);
}

/**
 * Why a press at `seconds` is wrong, or null when it is a good pass:
 * - `line`: the line beside the car is continuous;
 * - `traffic`: the line is broken but something is coming;
 * - `ends`: the line is broken and the road clear, but the line turns
 *   continuous before the car would be back on its side.
 */
export function passFault(seconds: number): "line" | "traffic" | "ends" | null {
  if (!brokenAt(onStrip(CAR.front, seconds))) return "line";
  if (!brokenBetween(CAR.rear, LORRY.front, seconds)) return "line";
  if (!roadClear(seconds)) return "traffic";
  const back = LORRY.front + ROAD_SPEED * PASS_SECONDS;
  if (!brokenBetween(CAR.rear, back, seconds)) return "ends";
  return null;
}

/**
 * A press of Overtake at `seconds` into the strips' own animation: judged
 * now, or a reaction time ago if that was a good pass (`reaction.ts`).
 */
export function judgePass(seconds: number) {
  const judged = judgedAt(seconds, (t) => passFault(t) === null);
  return {
    at: judged.at,
    fault: judged.good ? null : passFault(seconds),
  };
}

/** A moment in the loop when the pass is good, for Show me. */
export function goodMoment(): number {
  for (let t = 0; t < PERIOD; t += 0.1) {
    if (passFault(t) === null && passFault(t + 0.6) === null) return t + 0.3;
  }
  return 0;
}
