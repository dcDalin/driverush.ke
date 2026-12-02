/**
 * The street scenes of the "signs-and-signals" chapter (`street.ts` says how one is
 * written; `helpers.ts` has your car, parked cars and people walking).
 */
import { walk, you } from "../helpers";
import { kmh, type StreetScene } from "../street";

export const scenes = {
  /**
   * 2.3: you have just passed a "Children crossing ahead" sign at 50 km/h.
   * Children are on the pavement on your side further on; one runs across.
   * The story slows down as soon as the sign is passed and stops short;
   * "keep" holds 50 until the child is in the road.
   */
  "signs-children-ahead": {
    label:
      "A road past a school. You have just passed a warning sign for children crossing, at 50 km/h. Further on, children are on the pavement on your side.",
    layout: { centre: "broken" },
    props: [
      { name: "block-a", x: 90, y: 6, heading: 90 },
      { name: "tree-round", x: 200, y: 12 },
      { name: "fence", x: 250, y: 22, heading: 90 },
      { name: "block-b", x: 370, y: 6, heading: 90 },
      { name: "lamp", x: 150, y: 138, heading: 270 },
      { name: "tree-small", x: 60, y: 158 },
      { name: "bush", x: 320, y: 156 },
    ],
    actors: [
      you(-100, 50, { then: { t: 0.6, cruise: kmh(25) } }),
      walk(
        "friend",
        "child",
        [
          { x: 330, y: 30 },
          { x: 370, y: 30 },
        ],
        1,
        0.4,
      ),
      {
        ...walk(
          "child",
          "child",
          [
            { x: 300, y: 28 },
            { x: 300, y: 150 },
          ],
          2.4,
          1.4,
        ),
        mark: true,
      },
    ],
    seconds: 5,
    freeze: 0.6,
    outcomes: {
      slow: { change: {} },
      keep: {
        change: {
          you: { then: undefined },
          // She sees the car at the last moment and stops, a step out.
          child: {
            stops: [
              { at: 20, hold: 1.6 },
              { at: 128, hold: Infinity },
            ],
          },
        },
      },
    },
    hazard: { actor: "child", from: 0, to: 1.9 },
  },
} satisfies Record<string, StreetScene>;
