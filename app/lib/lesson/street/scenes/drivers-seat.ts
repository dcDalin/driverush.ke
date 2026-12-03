/**
 * Chapter 5, "In the driver's seat": stopping at the kerb and moving off,
 * with traffic behind you. What the mirror check and the signal are for:
 * the driver behind can only react to what you show him.
 */
import { lane, parked, you } from "../helpers";
import { alongYours, kmh, type StreetScene, YOUR_LANE } from "../street";

/** Traffic passing cars parked at the kerb: out towards the middle. */
const PASSING = [
  { x: -400, y: 80 },
  { x: 1400, y: 80 },
];

export const scenes = {
  /**
   * 5.5: you want to stop at the kerb behind a parked pickup, outside a
   * duka. A matatu follows close behind. Stop hard with no warning, and it
   * only just stops; look, signal and ease off, and it slows with you.
   */
  "seat-stop-at-duka": {
    label:
      "A shopping street at 40 km/h. A pickup is parked at the kerb ahead, outside a duka. A matatu follows close behind you.",
    layout: { centre: "broken" },
    props: [
      { name: "shop", x: 110, y: 8, heading: 90 },
      { name: "shop", x: 330, y: 8, heading: 90 },
      { name: "man-stand", x: 300, y: 30, heading: 180 },
      { name: "lamp", x: 210, y: 138, heading: 270 },
      { name: "tree-small", x: 80, y: 160 },
      { name: "bush", x: 330, y: 158 },
    ],
    actors: [
      you(-40, 40, {
        path: [
          { x: -400, y: lane.yours },
          { x: 190, y: lane.yours },
          { x: 240, y: 52 },
          { x: 1400, y: 52 },
        ],
        stops: [{ at: 700, hold: Infinity, rate: 3, after: 0.3 }],
      }),
      parked("pickup", 350, "pickup"),
      {
        id: "behind",
        kind: "matatu",
        look: { vehicle: "matatu" },
        path: YOUR_LANE,
        from: alongYours(-205),
        speed: kmh(40),
        cruise: kmh(40),
        headway: 0.8,
        reaction: 0.75,
        mark: true,
      },
    ],
    seconds: 5.5,
    freeze: 0.3,
    outcomes: {
      msm: { change: {} },
      sudden: {
        change: { you: { stops: undefined, brakeAt: { t: 1.5, decel: 7 } } },
      },
    },
    signals: [{ actor: "you", side: "left", from: 0.4, to: 5.5, in: ["msm"] }],
    teach: {
      watch: "Watch the matatu behind you as you stop",
      moments: [
        { at: 0.3, actor: "behind", text: "Close behind: mirror first" },
        { at: 2, actor: "behind", text: "He reacts to what you show him" },
        { at: 3.8, actor: "behind", text: "See how close he came" },
      ],
    },
  },

  /**
   * 5.4: you are parked at the kerb with your signal on. A car is coming
   * up behind you in your lane. Pull out now and it has to brake hard.
   */
  "seat-move-off": {
    label:
      "You are parked at the kerb, about to move off. A car is coming up behind you in your lane at 40 km/h.",
    layout: { centre: "broken" },
    props: [
      { name: "house-a", x: 110, y: 8, heading: 90 },
      { name: "tree-round", x: 300, y: 12 },
      { name: "lamp", x: 250, y: 138, heading: 270 },
      { name: "bush", x: 90, y: 156 },
      { name: "tree-small", x: 350, y: 162 },
    ],
    actors: [
      you(195, 0, {
        speed: 0,
        cruise: 0,
        path: [
          { x: -400, y: 48 },
          { x: 200, y: 48 },
          { x: 245, y: 72 },
          { x: 1400, y: 72 },
        ],
        from: 195 + 400,
      }),
      {
        id: "car",
        kind: "car",
        look: { vehicle: "car-silver" },
        path: PASSING,
        from: alongYours(-70),
        speed: kmh(40),
        cruise: kmh(40),
        reaction: 0.75,
        mark: true,
      },
    ],
    seconds: 6,
    freeze: 0.8,
    outcomes: {
      go: { change: { you: { then: { t: 0.9, cruise: kmh(20) } } } },
      wait: { change: { you: { then: { t: 3.5, cruise: kmh(20) } } } },
    },
    signals: [{ actor: "you", side: "right", from: 0, to: 6 }],
    teach: {
      watch: "Watch the car coming up behind you",
      moments: [
        { at: 0.6, actor: "car", text: "Not far back, and not slowing" },
        { at: 2.4, actor: "car", text: "A signal does not make room" },
        { at: 4.4, actor: "you", text: "Now the road behind is clear" },
      ],
    },
  },

  /**
   * Road test: a quiet road; you want to stop at the kerb outside a house,
   * a car close behind you.
   */
  "seat-rt-stop": {
    label:
      "A residential road at 40 km/h. You want to stop at the kerb outside a house just ahead. A car follows close behind you.",
    layout: { centre: "broken" },
    props: [
      { name: "house-b", x: 80, y: 6, heading: 90 },
      { name: "tree-palm", x: 190, y: 12 },
      { name: "house-a", x: 310, y: 8, heading: 90 },
      { name: "woman-stand", x: 290, y: 30, heading: 180 },
      { name: "bush", x: 150, y: 158 },
      { name: "tree-round", x: 340, y: 166, heading: 270 },
    ],
    actors: [
      you(-60, 40, {
        path: [
          { x: -400, y: lane.yours },
          { x: 200, y: lane.yours },
          { x: 250, y: 52 },
          { x: 1400, y: 52 },
        ],
        stops: [{ at: 720, hold: Infinity, rate: 3, after: 0.3 }],
      }),
      {
        id: "behind",
        kind: "car",
        look: { vehicle: "car-white" },
        path: YOUR_LANE,
        from: alongYours(-215),
        speed: kmh(40),
        cruise: kmh(40),
        headway: 0.8,
        reaction: 0.75,
        mark: true,
      },
    ],
    seconds: 5.5,
    freeze: 0.3,
    outcomes: {
      msm: { change: {} },
      sudden: {
        change: { you: { stops: undefined, brakeAt: { t: 1.7, decel: 7 } } },
      },
    },
    signals: [{ actor: "you", side: "left", from: 0.4, to: 5.5, in: ["msm"] }],
    teach: {
      watch: "Watch the car behind you as you slow",
      moments: [
        { at: 0.3, actor: "behind", text: "A car close behind: mirror first" },
        { at: 2.2, actor: "behind", text: "He only knows what you show him" },
        { at: 4.4, actor: "behind", text: "How much room did he have left?" },
      ],
    },
  },

  /**
   * Road test: you are parked behind another parked car and must pull out
   * round it. A matatu is coming up behind you in your lane.
   */
  "seat-rt-pull-round": {
    label:
      "You are parked at the kerb behind another parked car, and want to move off. A matatu is coming up behind you in your lane at 40 km/h.",
    layout: { centre: "broken" },
    props: [
      { name: "shop", x: 90, y: 8, heading: 90 },
      { name: "block-a", x: 300, y: 6, heading: 90 },
      { name: "lamp", x: 200, y: 138, heading: 270 },
      { name: "tree-small", x: 330, y: 162 },
    ],
    actors: [
      you(150, 0, {
        speed: 0,
        cruise: 0,
        path: [
          { x: -400, y: 48 },
          { x: 165, y: 48 },
          { x: 205, y: 72 },
          { x: 1400, y: 72 },
        ],
        from: 150 + 400,
      }),
      parked("parked", 250, "car-blue"),
      {
        id: "matatu",
        kind: "matatu",
        look: { vehicle: "matatu" },
        path: PASSING,
        from: alongYours(-110),
        speed: kmh(40),
        cruise: kmh(40),
        reaction: 0.75,
        mark: true,
      },
    ],
    seconds: 6,
    freeze: 0.8,
    outcomes: {
      go: { change: { you: { then: { t: 0.9, cruise: kmh(18) } } } },
      wait: { change: { you: { then: { t: 3.4, cruise: kmh(18) } } } },
    },
    signals: [{ actor: "you", side: "right", from: 0, to: 6 }],
    teach: {
      watch: "Watch the matatu coming up behind you",
      moments: [
        { at: 0.6, actor: "matatu", text: "Matatu coming, not slowing" },
        { at: 2.4, actor: "matatu", text: "Your signal is not right of way" },
        { at: 4.3, actor: "you", text: "Clear behind: room to pull out" },
      ],
    },
  },
} satisfies Record<string, StreetScene>;
