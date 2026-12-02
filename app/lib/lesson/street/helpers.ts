/**
 * Helpers for writing street scenes (`street.ts`): your car, parked cars,
 * people walking. Each chapter's scenes are a file in `scenes/`.
 */
import { alongYours, kmh, STREET, type StreetActor, YOUR_LANE } from "./street";

export const { lane } = STREET;

/** Your car on a straight run along your lane (or a lane of its own), at a speed. */
export const you = (
  x: number,
  speed: number,
  extra: Partial<StreetActor> = {},
): StreetActor => ({
  id: "you",
  kind: "car",
  look: { vehicle: "you" },
  path: YOUR_LANE,
  from: alongYours(x),
  speed: kmh(speed),
  cruise: kmh(speed),
  reaction: 0.75,
  ...extra,
});

/** A vehicle parked on your side, tight to the kerb (it never moves). */
export const parked = (
  id: string,
  x: number,
  vehicle:
    | "car-silver"
    | "car-blue"
    | "car-grey"
    | "car-red"
    | "car-white"
    | "pickup"
    | "matatu",
  y = 50,
): StreetActor => ({
  id,
  kind: vehicle === "matatu" ? "matatu" : "car",
  look: { vehicle },
  path: [
    { x: -400, y },
    { x: 1400, y },
  ],
  from: x + 400,
  speed: 0,
  cruise: 0,
  looks: false,
});

/** A straight walk, then a stop at its end (and an optional wait first). */
export function walk(
  id: string,
  person: "child" | "man" | "woman" | "woman2",
  points: { x: number; y: number }[],
  pace: number,
  waitFor: number,
): StreetActor {
  let length = 0;
  for (let i = 1; i < points.length; i += 1) {
    length += Math.hypot(
      points[i]!.x - points[i - 1]!.x,
      points[i]!.y - points[i - 1]!.y,
    );
  }
  return {
    id,
    kind: "walker",
    look: { person },
    path: points,
    cruise: pace,
    waitFor,
    stops: [{ at: length + 6, hold: Infinity }],
  };
}

/** Your lane, nudged out to pass cars parked at the kerb. */
export const PAST_PARKED = [
  { x: -400, y: 70 },
  { x: 1400, y: 70 },
];
