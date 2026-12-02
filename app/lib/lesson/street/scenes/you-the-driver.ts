/**
 * The street scenes of the "you-the-driver" chapter (`street.ts` says how one is
 * written; `helpers.ts` has your car, parked cars and people walking).
 */
import { lane, you } from "../helpers";
import { kmh, type StreetScene } from "../street";

export const scenes = {
  /**
   * 9.1: a long straight road out of town. You are tired and your eyes
   * close for a moment (a micro-sleep): the car drifts over the centre
   * line as a lorry comes the other way. You jolt awake as it passes,
   * a hand's width away, and pull back into your lane.
   */
  "you-drift-off": {
    label:
      "A long, straight two-way road out of town. You are driving home at 60 km/h after a night shift. A lorry is coming the other way.",
    layout: { centre: "broken" },
    props: [
      { name: "tree-large", x: 50, y: 10 },
      { name: "tree-palm", x: 190, y: 12 },
      { name: "fence", x: 300, y: 22, heading: 90 },
      { name: "bush", x: 110, y: 156 },
      { name: "tree-round", x: 260, y: 160 },
      { name: "tree-small", x: 370, y: 158 },
    ],
    actors: [
      {
        ...you(-60, 60, {
          // Nobody is driving: nothing is seen, and the foot stays down.
          looks: false,
          path: [
            { x: -400, y: lane.yours },
            { x: 0, y: lane.yours },
            { x: 200, y: 96 },
            { x: 330, y: 96 },
            { x: 480, y: lane.yours },
            { x: 1400, y: lane.yours },
          ],
        }),
        mark: true,
      },
      {
        id: "lorry",
        kind: "lorry",
        look: { vehicle: "lorry" },
        path: [
          { x: 1400, y: lane.oncoming + 4 },
          { x: -400, y: lane.oncoming + 4 },
        ],
        from: 1400 - 560,
        speed: kmh(60),
        cruise: kmh(60),
        looks: false,
      },
    ],
    seconds: 4,
    freeze: 1,
  },

  /**
   * 9.5: a car overtakes you, cuts in close in front and brakes hard (a
   * "brake check"), then stops dead. Drop back, and you stop with about
   * 4 m to spare; close up behind him to make a point, and about 1 m.
   */
  "you-cut-off": {
    label:
      "A busy road in town at 40 km/h. A white car overtakes you, cuts in just in front of you and brakes.",
    layout: { centre: "broken" },
    props: [
      { name: "shop", x: 70, y: 8, heading: 90 },
      { name: "tree-round", x: 200, y: 12 },
      { name: "block-a", x: 320, y: 6, heading: 90 },
      { name: "lamp", x: 140, y: 138, heading: 270 },
      { name: "bush", x: 290, y: 156 },
    ],
    actors: [
      you(-60, 40, { then: { t: 1.4, cruise: kmh(20) } }),
      {
        id: "car",
        kind: "car",
        look: { vehicle: "car-white" },
        path: [
          { x: -400, y: lane.oncoming },
          { x: 0, y: lane.oncoming },
          { x: 110, y: lane.yours },
          { x: 1400, y: lane.yours },
        ],
        from: 400 + 40,
        speed: kmh(50),
        cruise: kmh(50),
        looks: false,
        then: { t: 0.6, cruise: kmh(20) },
        brakeAt: { t: 2.6, decel: 6.5 },
        mark: true,
      },
    ],
    seconds: 5,
    freeze: 1.4,
    outcomes: {
      back: { change: {} },
      close: { change: { you: { then: { t: 1.4, cruise: kmh(55) } } } },
    },
    // What the physics gives: about 4 m to spare, or about 1 m.
    flags: {
      back: { text: "4 m to spare", at: 3.4 },
      close: { text: "1 m to spare", at: 3.9 },
    },
  },
} satisfies Record<string, StreetScene>;
