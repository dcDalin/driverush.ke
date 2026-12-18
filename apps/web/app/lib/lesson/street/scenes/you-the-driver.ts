/**
 * The street scenes of the "you-the-driver" chapter (`street.ts` says how one is
 * written; `helpers.ts` has your car, parked cars and people walking).
 */
import { lane, walk, you } from "../helpers";
import { alongYours, kmh, type StreetScene } from "../street";

export const scenes = {
  /**
   * 9.1: a long straight road out of town. You are tired and your eyes
   * close for a moment (a micro-sleep): the car drifts over the centre
   * line as a lorry comes the other way. You jolt awake as it passes,
   * less than half a metre away, and pull back into your lane.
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
    teach: {
      watch: "Watch your car and the lorry coming the other way",
      moments: [
        { at: 0.6, actor: "you", text: "Eyes shut: nobody is steering" },
        { at: 1.9, actor: "lorry", text: "Into its lane at full speed" },
        { at: 3.2, actor: "you", text: "Awake again by luck alone" },
      ],
    },
  },

  /**
   * The road test's phone (a variant of 9.2's matatu, so the test is not
   * the lesson again): you follow a pickup through a trading centre; a man
   * steps off the far pavement to cross, and the pickup stops for him.
   * Eyes up, you stop behind it; a glance at the phone, and you are late.
   */
  "you-phone-pickup": {
    label:
      "A two-way road through a trading centre. You follow a pickup at 50 km/h. Your phone buzzes on the seat. Ahead, a man stands at the kerb on your side.",
    layout: { centre: "broken" },
    props: [
      { name: "shop", x: 60, y: 8, heading: 90 },
      { name: "tree-round", x: 190, y: 12 },
      { name: "block-b", x: 300, y: 6, heading: 90 },
      { name: "lamp", x: 120, y: 138, heading: 270 },
      { name: "bush", x: 250, y: 158 },
    ],
    actors: [
      you(-120, 50, { looks: false, brakeAt: { t: 1.5, decel: 6.5 } }),
      {
        id: "pickup",
        kind: "car",
        look: { vehicle: "pickup" },
        path: [
          { x: -400, y: lane.yours },
          { x: 1400, y: lane.yours },
        ],
        from: alongYours(0),
        speed: kmh(50),
        cruise: kmh(50),
        reaction: 0.3,
        stops: [{ at: alongYours(260), hold: Infinity, rate: 6.5, after: 1.3 }],
        looks: false,
        mark: true,
      },
      walk(
        "man",
        "man",
        [
          { x: 378, y: 28 },
          { x: 378, y: 152 },
        ],
        1.3,
        1.2,
      ),
    ],
    seconds: 5,
    freeze: 1.4,
    outcomes: {
      brake: { change: {} },
      late: { change: { you: { brakeAt: { t: 2.3, decel: 6.5 } } } },
    },
    teach: {
      watch: "Watch the road ahead of the pickup",
      moments: [
        { at: 1.2, actor: "man", text: "Why the pickup is about to stop" },
        { at: 2.5, actor: "pickup", text: "Only eyes up see it stop" },
        { at: 3.8, actor: "pickup", text: "How much room was left?" },
      ],
    },
  },

  /**
   * The road test's temper (a variant of `you-cut-off`): a matatu
   * overtakes you, cuts in close in front to reach a stage, and stops
   * there. Drop back and you stop with room; close up to make a point,
   * and you have almost none.
   */
  "you-matatu-cuts-in": {
    label:
      "A busy road in town at 40 km/h, a matatu stage ahead on your side. A matatu overtakes you, cuts in just in front of you and brakes for the stage.",
    layout: { centre: "broken", stage: { from: 250, to: 340 } },
    props: [
      { name: "block-a", x: 80, y: 6, heading: 90 },
      { name: "woman-stand", x: 300, y: 28, heading: 180 },
      { name: "man-stand", x: 320, y: 30, heading: 180 },
      { name: "tree-round", x: 380, y: 12 },
      { name: "lamp", x: 180, y: 138, heading: 270 },
      { name: "bush", x: 280, y: 156 },
    ],
    actors: [
      you(-60, 40, { then: { t: 1.4, cruise: kmh(20) } }),
      {
        id: "matatu",
        kind: "matatu",
        look: { vehicle: "matatu" },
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
        brakeAt: { t: 2.6, decel: 6 },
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
      back: { text: "4 m to spare", at: 4.8 },
      close: { text: "1 m to spare", at: 4.4 },
    },
    teach: {
      watch: "Watch the matatu and the stage ahead",
      moments: [
        { at: 0.6, actor: "matatu", text: "It cut in and took your gap" },
        { at: 2, actor: "matatu", text: "A stage ahead: it will stop" },
        { at: 3.3, actor: "you", text: "The gap behind it is your choice" },
      ],
      guides: [
        { kind: "gap", behind: "you", ahead: "matatu", from: 1.2, to: 4.2 },
      ],
    },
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
    teach: {
      watch: "Watch the white car once it is in front",
      moments: [
        { at: 0.6, actor: "car", text: "He took your space" },
        { at: 1.9, actor: "you", text: "Your gap is yours to choose" },
        { at: 3.1, actor: "car", text: "Stopped dead: only room saves you" },
      ],
      guides: [
        { kind: "gap", behind: "you", ahead: "car", from: 1.2, to: 4.2 },
      ],
    },
  },
} satisfies Record<string, StreetScene>;
