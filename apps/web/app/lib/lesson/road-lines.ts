/**
 * The lines painted on the road, as the handbook's Unit 3 gives them (p. 10):
 * white lines divide lanes going the same way, a yellow line down the middle
 * divides a two-way road, and in both a broken line may be crossed when the
 * road is clear while a continuous one may not. `<LineArt>` draws them and
 * the overtaking scene judges by them (`overtake.ts`).
 */
export const ROAD_LINES = {
  "white-broken": {
    name: "Broken white line",
    where: "Between lanes going the same way",
    means: "You may change lanes or overtake, if the road is clear and safe.",
    colour: "white",
    broken: true,
  },
  "white-continuous": {
    name: "Continuous white line",
    where: "Between lanes going the same way",
    means: "No changing lanes and no overtaking.",
    colour: "white",
    broken: false,
  },
  "yellow-broken": {
    name: "Broken yellow line",
    where: "Down the middle of a two-way road",
    means: "You may overtake, if the road is clear.",
    colour: "yellow",
    broken: true,
  },
  "yellow-continuous": {
    name: "Continuous yellow line",
    where: "Down the middle of a two-way road",
    means: "Stick to your side. No overtaking.",
    colour: "yellow",
    broken: false,
  },
} as const satisfies Record<
  string,
  {
    name: string;
    where: string;
    means: string;
    colour: "white" | "yellow";
    broken: boolean;
  }
>;

export type RoadLine = keyof typeof ROAD_LINES;

export function isRoadLine(kind: string): kind is RoadLine {
  return Object.hasOwn(ROAD_LINES, kind);
}

/** Why you may not overtake, or null when you may. */
export type NoPass = "line" | "traffic";

/**
 * May you cross this line to overtake? The line decides first: a continuous
 * one is no, whatever the road looks like. A broken one is yes only when the
 * road is clear.
 */
export function mayOvertake(line: RoadLine, roadClear: boolean): NoPass | null {
  if (!ROAD_LINES[line].broken) return "line";
  return roadClear ? null : "traffic";
}
