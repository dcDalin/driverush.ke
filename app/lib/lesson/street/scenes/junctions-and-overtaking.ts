/**
 * Chapter 7, "Junctions, turns and overtaking": turning into side roads,
 * and being overtaken. The rules behind them are the Traffic Rules':
 * turning left keeps close to the left side of each road (r. 76), turning
 * right drives round the point where the two roads' centre lines meet
 * (r. 77), and a driver being overtaken keeps left and lets the other by
 * (r. 73(1), r. 74).
 */
import { lane, you } from "../helpers";
import { alongOncoming, kmh, type StreetScene } from "../street";

/** Turning right into the side road on the oncoming side (x 280). */
const SIDE_ROAD = { x: 280, width: 60 } as const;
/** The side road's two halves: out of it (heading up), into it (down). */
const OUT_LANE = SIDE_ROAD.x - 15;
const IN_LANE = SIDE_ROAD.x + 15;

/** Round the point where the centre lines meet (r. 77), then down the side road's own half. */
const SQUARE_TURN = [
  { x: -400, y: lane.yours },
  { x: 250, y: lane.yours },
  { x: 290, y: 74 },
  { x: IN_LANE, y: 110 },
  { x: IN_LANE, y: 400 },
];
/** The corner cut: across early, into the side road's wrong half. */
const CUT_TURN = [
  { x: -400, y: lane.yours },
  { x: 205, y: lane.yours },
  { x: OUT_LANE, y: 120 },
  { x: OUT_LANE, y: 400 },
];

/** Turning left into the side road on your side (x 300). */
const LEFT_TURN = [
  { x: -400, y: lane.yours },
  { x: 250, y: lane.yours },
  { x: 283, y: 40 },
  { x: 285, y: -200 },
];

export const scenes = {
  /**
   * 7.1: you turn right into a side road. A boda boda waits at its mouth,
   * on its own side, to come out. Round the middle of the junction, you
   * pass it with room; cut the corner, and you drive at it.
   */
  "jo-cut-the-corner": {
    label:
      "A two-way road with a side road going off to the right. You are about to turn right into it at 20 km/h. A boda boda waits at the side road's mouth, on its left, to come out.",
    layout: {
      centre: "broken",
      sideRoad: { x: SIDE_ROAD.x, width: SIDE_ROAD.width, side: "near" },
    },
    props: [
      { name: "shop", x: 90, y: 8, heading: 90 },
      { name: "tree-round", x: 220, y: 12 },
      { name: "block-b", x: 340, y: 6, heading: 90 },
      { name: "tree-round", x: 150, y: 166, heading: 270 },
      { name: "lamp", x: 330, y: 140, heading: 270 },
      { name: "tree-small", x: 380, y: 160 },
    ],
    actors: [
      you(100, 20, { path: SQUARE_TURN, from: 500, looks: false }),
      {
        id: "boda",
        kind: "boda",
        look: { boda: true },
        path: [
          { x: OUT_LANE, y: 400 },
          { x: OUT_LANE, y: -200 },
        ],
        from: 400 - 148,
        speed: 0,
        cruise: 0,
        looks: false,
        mark: true,
      },
    ],
    seconds: 5,
    freeze: 0.5,
    outcomes: {
      square: { change: {} },
      cut: { change: { you: { path: CUT_TURN } } },
    },
    teach: {
      watch: "Watch the boda waiting at the side road",
      moments: [
        { at: 0.5, actor: "boda", text: "In the half for coming out" },
        { at: 2.6, actor: "you", text: "Where you turn decides your half" },
        { at: 4, actor: "boda", text: "Its half, not yours" },
      ],
    },
  },

  /**
   * The road test's turn right (a variant of `jo-cut-the-corner`, so the
   * test is not the lesson's hook again): the same corner, a car waiting
   * at the side road's mouth in place of the boda boda.
   */
  "jo-car-at-the-side-road": {
    label:
      "A two-way road with a side road going off to the right, by a petrol station. You are about to turn right into it at 20 km/h. A blue car waits at the side road's mouth, on its left, to come out.",
    layout: {
      centre: "broken",
      sideRoad: { x: SIDE_ROAD.x, width: SIDE_ROAD.width, side: "near" },
    },
    props: [
      { name: "block-a", x: 80, y: 6, heading: 90 },
      { name: "tree-palm", x: 210, y: 12 },
      { name: "shop", x: 350, y: 8, heading: 90 },
      { name: "bush", x: 140, y: 158 },
      { name: "man-stand", x: 330, y: 142, heading: 270 },
      { name: "tree-round", x: 385, y: 162 },
    ],
    actors: [
      you(100, 20, { path: SQUARE_TURN, from: 500, looks: false }),
      {
        id: "car",
        kind: "car",
        look: { vehicle: "car-blue" },
        path: [
          { x: OUT_LANE, y: 400 },
          { x: OUT_LANE, y: -200 },
        ],
        from: 400 - 152,
        speed: 0,
        cruise: 0,
        looks: false,
        mark: true,
      },
    ],
    seconds: 5,
    freeze: 0.5,
    outcomes: {
      square: { change: {} },
      cut: { change: { you: { path: CUT_TURN } } },
    },
    teach: {
      watch: "Watch the blue car waiting to come out",
      moments: [
        { at: 0.5, actor: "car", text: "It is in the half for coming out" },
        { at: 2.6, actor: "you", text: "The middle is still ahead" },
        { at: 4, actor: "you", text: "Your half is the left one" },
      ],
    },
  },

  /**
   * 7.1: you turn left into a side road. A woman walks along the
   * pavement across its mouth; she is crossing the road you are turning
   * into.
   */
  "jo-walker-in-the-side-road": {
    label:
      "A two-way road with a side road going off to the left. You are about to turn left into it at 25 km/h. A woman walks along the pavement towards the side road's mouth.",
    layout: { centre: "broken", sideRoad: { x: 300, width: 64, side: "far" } },
    props: [
      { name: "block-a", x: 120, y: 6, heading: 90 },
      { name: "tree-round", x: 380, y: 10 },
      { name: "lamp", x: 200, y: 138, heading: 270 },
      { name: "tree-small", x: 260, y: 166, heading: 270 },
      { name: "bush", x: 90, y: 158 },
    ],
    actors: [
      you(100, 20, {
        path: LEFT_TURN,
        from: 500,
        then: { t: 0.5, cruise: kmh(15) },
        sees: "path",
        // You wait short of the corner while she crosses its mouth.
        stops: [{ at: 640, until: 5.4, hold: 0, after: 0.75 }],
      }),
      {
        id: "woman",
        kind: "walker",
        look: { person: "woman" },
        path: [
          { x: 335, y: 33 },
          { x: 180, y: 33 },
        ],
        cruise: 1.5,
        stops: [{ at: 160, hold: Infinity }],
        mark: true,
      },
    ],
    seconds: 8,
    freeze: 1.5,
    outcomes: {
      wait: { change: {} },
      turn: { change: { you: { stops: [], looks: false } } },
    },
    hazard: { actor: "woman", from: 0, to: 2.2 },
    teach: {
      moments: [
        { at: 1, actor: "woman", text: "Crossing the road you turn into" },
        { at: 4.2, actor: "you", text: "Waiting until she is across" },
        { at: 6, actor: "you", text: "She is clear: now turn" },
      ],
    },
  },

  /**
   * 7.3: a matatu overtakes you on a two-way road, and a car is coming
   * the other way. Ease off and it gets back in ahead of you; speed up and
   * it has nowhere to go.
   */
  "jo-being-overtaken": {
    label:
      "A two-way road with a broken line down the middle. You drive at 50 km/h. A matatu has pulled out to overtake you, and a car is coming towards you in the other lane.",
    layout: { centre: "broken" },
    props: [
      { name: "tree-large", x: 50, y: 10 },
      { name: "tree-palm", x: 200, y: 12 },
      { name: "tree-oak", x: 330, y: 8 },
      { name: "bush", x: 120, y: 158 },
      { name: "tree-round", x: 280, y: 160 },
    ],
    actors: [
      you(0, 50, { then: { t: 0.9, cruise: kmh(20) } }),
      {
        id: "matatu",
        kind: "matatu",
        look: { vehicle: "matatu" },
        path: [
          { x: -400, y: lane.oncoming },
          { x: 340, y: lane.oncoming },
          { x: 410, y: lane.yours },
          { x: 1400, y: lane.yours },
        ],
        from: 400 - 43,
        speed: kmh(65),
        cruise: kmh(65),
        looks: false,
        mark: true,
      },
      {
        id: "oncoming",
        kind: "car",
        look: { vehicle: "car-white" },
        path: [
          { x: 1400, y: lane.oncoming },
          { x: -400, y: lane.oncoming },
        ],
        from: alongOncoming(760),
        speed: kmh(50),
        cruise: kmh(50),
        looks: false,
      },
    ],
    seconds: 5,
    freeze: 0.9,
    outcomes: {
      ease: { change: {} },
      speed: {
        // A `then` acts a reaction time (0.75 s) late: the foot goes down at the freeze.
        change: { you: { then: { t: 0.15, cruise: kmh(80) }, looks: false } },
      },
    },
    teach: {
      watch: "Watch the matatu and the car coming the other way",
      moments: [
        {
          at: 0.9,
          actor: "oncoming",
          text: "Oncoming: the matatu must get in",
        },
        { at: 2.3, actor: "matatu", text: "Its only way back is your lane" },
        { at: 3.6, actor: "you", text: "Your speed opened or shut its gap" },
      ],
    },
  },
} satisfies Record<string, StreetScene>;
