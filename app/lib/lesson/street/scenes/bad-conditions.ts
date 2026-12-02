/**
 * The street scenes of the "bad-conditions" chapter (`street.ts` says how one is
 * written; `helpers.ts` has your car, parked cars and people walking).
 */
import { lane, you } from "../helpers";
import { kmh, type StreetScene } from "../street";

/** Wet tar: the tyres' grip (`sim/drive.ts`; dry tar is about 0.8). */
const WET = 0.5;

export const scenes = {
  /**
   * 10.4: rain, and a left turn into a side road. Slow down on the
   * straight, before the turn, and the car goes round. Keep your speed
   * into the turn and the front tyres cannot hold it: the car runs wide
   * (a front-wheel skid), towards a boda boda waiting to come out.
   */
  "bad-wet-turn": {
    label:
      "It is raining. You are coming up to a left turn into a side road at 40 km/h. A boda boda waits at the mouth of the side road to come out.",
    layout: { centre: "broken", sideRoad: { x: 300, width: 64, side: "far" } },
    props: [
      { name: "block-a", x: 110, y: 6, heading: 90 },
      { name: "tree-round", x: 380, y: 10 },
      { name: "lamp", x: 200, y: 138, heading: 270 },
      { name: "tree-small", x: 90, y: 158 },
      { name: "tree-round", x: 320, y: 168, heading: 270 },
    ],
    actors: [
      you(-60, 40, {
        grip: WET,
        looks: false,
        then: { t: 0.8, cruise: kmh(18) },
        path: [
          { x: -400, y: lane.yours },
          { x: 256, y: lane.yours },
          { x: 282, y: 40 },
          { x: 285, y: -200 },
        ],
      }),
      {
        id: "boda",
        kind: "boda",
        look: { boda: true },
        path: [
          { x: 316, y: -200 },
          { x: 316, y: 30 },
        ],
        from: 226,
        speed: 0,
        cruise: 0,
        looks: false,
        mark: true,
      },
    ],
    seconds: 6.5,
    freeze: 0.8,
    outcomes: {
      slow: { change: {} },
      fast: { change: { you: { then: undefined } } },
    },
  },
} satisfies Record<string, StreetScene>;
