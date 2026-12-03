/**
 * Chapter 4, "What happens next?": the hazard scenes. Kenyan roads, Kenyan
 * risks: pedestrians are about 37% of road deaths and motorcyclists about
 * 25% (NTSA, FY2024/25), so most scenes are about them.
 */
import { lane, parked, PAST_PARKED, walk, you } from "../helpers";
import { alongYours, kmh, type StreetScene } from "../street";

export const scenes = {
  /**
   * 4.1: a residential street, cars parked on your side. A ball rolls out
   * between two of them; a child runs out after it. Your car (the story)
   * sees the ball, covers the brake and stops short.
   */
  "ball-between-cars": {
    label:
      "A quiet street with cars parked on your side. Your car comes along at 30 km/h. A ball rolls out into the road between two parked cars.",
    layout: { centre: "broken" },
    props: [
      { name: "house-a", x: 60, y: 8, heading: 90 },
      { name: "tree-round", x: 150, y: 12 },
      { name: "house-b", x: 250, y: 6, heading: 90 },
      { name: "tree-large", x: 350, y: 10 },
      { name: "lamp", x: 210, y: 138, heading: 270 },
      { name: "bush", x: 90, y: 156 },
      { name: "tree-small", x: 330, y: 158 },
    ],
    actors: [
      you(-40, 30, {
        path: PAST_PARKED,
        from: 360,
        brakeAt: { t: 1.85, decel: 6 },
      }),
      parked("parked-a", 180, "car-blue"),
      parked("parked-b", 240, "pickup"),
      {
        id: "ball",
        kind: "walker",
        look: { ball: true },
        path: [
          { x: 211, y: 30 },
          { x: 211, y: 112 },
          { x: 211, y: 150 },
        ],
        cruise: 4,
        waitFor: 1.1,
        stops: [{ at: 112, hold: Infinity }],
      },
      {
        ...walk(
          "child",
          "child",
          [
            { x: 209, y: 22 },
            { x: 209, y: 70 },
          ],
          2.6,
          2.1,
        ),
        mark: true,
      },
    ],
    seconds: 5,
    freeze: 1.75,
    hazard: { actor: "ball", from: 1.1, to: 2.4 },
    flags: { "": { text: "Child runs out", at: 2.6 } },
    teach: {
      watch: "Watch the gaps between the parked cars",
      moments: [
        { at: 1.2, actor: "ball", text: "A ball: the clue" },
        { at: 2.3, actor: "child", text: "And the child it belongs to" },
        { at: 3.2, actor: "you", text: "Slowed at the ball: room to stop" },
      ],
      guides: [
        {
          kind: "spot",
          x: 211,
          y: 50,
          text: "Someone can come out here",
          from: 0.6,
          to: 2.2,
        },
      ],
    },
  },

  /**
   * 4.2: a matatu stopped at a stage on your side; its passengers got off.
   * One walks out from in front of it, hidden by it until he is in the road.
   */
  "matatu-stage": {
    label:
      "A matatu has stopped at a stage on your side of the road, and its passengers have got off. You come up behind it at 40 km/h to pass it.",
    layout: { centre: "broken", stage: { from: 190, to: 290 } },
    props: [
      { name: "shop", x: 120, y: 8, heading: 90 },
      { name: "woman-stand", x: 205, y: 30, heading: 90 },
      { name: "man-stand", x: 262, y: 28, heading: 90 },
      { name: "tree-round", x: 340, y: 12 },
      { name: "lamp", x: 160, y: 138, heading: 270 },
      { name: "tree-small", x: 60, y: 158 },
      { name: "bush", x: 300, y: 156 },
    ],
    actors: [
      // Slows right down from the freeze (the decision a reaction time
      // before it shows), ready to stop short of the matatu's nose, and
      // waits there for the man; it looks along its way out round the
      // matatu, not into its back.
      you(-10, 40, {
        stops: [{ at: 659, hold: 0, until: 5.2, rate: 4.5, after: 0.25 }],
        sees: "path",
        path: [
          { x: -400, y: lane.yours },
          { x: 160, y: lane.yours },
          { x: 215, y: 84 },
          { x: 1400, y: 84 },
        ],
      }),
      parked("matatu", 245, "matatu", 51),
      {
        ...walk(
          "man",
          "man",
          [
            { x: 282, y: 30 },
            { x: 282, y: 140 },
          ],
          1.6,
          0.8,
        ),
        mark: true,
      },
    ],
    seconds: 5.5,
    freeze: 1,
    outcomes: {
      slow: { change: {} },
      pass: {
        change: {
          you: { stops: undefined },
          // He sees the car at the last moment and stops, a step out.
          man: {
            stops: [
              { at: 45, hold: 1.4 },
              { at: 116, hold: Infinity },
            ],
          },
        },
      },
    },
    hidden: ["man"],
    hazard: { actor: "man", from: 0.8, to: 2.3 },
    teach: {
      watch: "Watch the matatu and the space around it",
      moments: [
        { at: 0.5, actor: "matatu", text: "A stopped matatu hides people" },
        { at: 2.9, actor: "man", text: "He steps out from in front of it" },
        { at: 4.2, actor: "you", text: "The speed you pass at decides it" },
      ],
      guides: [
        {
          kind: "spot",
          x: 284,
          y: 48,
          text: "Someone can come out here",
          from: 0.2,
          to: 2.4,
        },
      ],
    },
  },

  /**
   * 4.3: you wait to turn left into a side road; a boda comes up on your
   * left, between you and the kerb.
   */
  "boda-on-your-left": {
    label:
      "Slow traffic, standing in a queue. You are about to turn left into a side road. A boda boda is coming up fast behind you, on your left, between the queue and the kerb.",
    layout: { centre: "broken", sideRoad: { x: 300, width: 64, side: "far" } },
    props: [
      { name: "block-a", x: 120, y: 6, heading: 90 },
      { name: "tree-round", x: 380, y: 10 },
      { name: "lamp", x: 200, y: 138, heading: 270 },
      { name: "tree-small", x: 90, y: 158 },
      { name: "tree-round", x: 320, y: 168, heading: 270 },
    ],
    actors: [
      you(230, 0, {
        speed: 0,
        cruise: 0,
        path: [
          { x: -400, y: lane.yours + 6 },
          { x: 262, y: lane.yours + 6 },
          { x: 292, y: 40 },
          { x: 300, y: -200 },
        ],
      }),
      // The slow queue you are in: standing traffic ahead and behind.
      parked("queue-ahead", 345, "car-blue", lane.yours + 6),
      parked("queue-front", 405, "car-white", lane.yours + 6),
      parked("queue-behind", 172, "car-grey", lane.yours + 6),
      {
        id: "boda",
        kind: "boda",
        look: { boda: true },
        path: [
          { x: -400, y: 45 },
          { x: 1400, y: 45 },
        ],
        from: 400 - 40,
        speed: kmh(30),
        cruise: kmh(30),
        looks: false,
        mark: true,
      },
    ],
    seconds: 4.5,
    freeze: 0.9,
    outcomes: {
      turn: {
        change: { you: { then: { t: 1, cruise: kmh(12) } } },
      },
      wait: {
        change: { you: { then: { t: 3.7, cruise: kmh(12) } } },
      },
    },
    hazard: { actor: "boda", from: 0, to: 1.6 },
    teach: {
      watch: "Watch the left side, behind your car",
      moments: [
        { at: 0.5, actor: "boda", text: "A boda, coming up on your left" },
        { at: 1.7, actor: "you", text: "Last look: over your left shoulder" },
        { at: 3.0, actor: "boda", text: "By your back door: the blind spot" },
      ],
      guides: [
        {
          kind: "zone",
          x: 165,
          y: 42,
          w: 45,
          h: 14,
          text: "Blind spot",
          from: 1.2,
          to: 3.2,
        },
      ],
    },
  },

  /**
   * 4.4: you follow a matatu at 40 km/h, a second behind. Someone on the
   * verge waves; the matatu stops for her, hard, with no warning. "brake"
   * (the story) eases off at once and opens the gap past 2 s before it
   * stops; "late" keeps the second and brakes at its brake lights.
   */
  "matatu-stops-anywhere": {
    label:
      "You are following a matatu at 40 km/h, a little close. Ahead, a woman at the side of the road waves it down.",
    layout: { centre: "solid" },
    props: [
      { name: "tree-large", x: 40, y: 10 },
      { name: "tree-palm", x: 170, y: 12 },
      { name: "woman2-stand", x: 430, y: 30, heading: 180 },
      { name: "tree-round", x: 380, y: 14 },
      { name: "bush", x: 120, y: 156 },
      { name: "tree-small", x: 260, y: 160 },
    ],
    actors: [
      // A second behind it. Seeing the wave, you ease off from the freeze
      // (the decision a reaction time before it shows), and cover the brake.
      you(-122, 40, {
        looks: false,
        then: { t: 0.45, cruise: kmh(25), rate: 2.5 },
        brakeAt: { t: 3.6, decel: 3.5 },
      }),
      {
        id: "matatu",
        kind: "matatu",
        look: { vehicle: "matatu" },
        path: [
          { x: -400, y: lane.yours },
          { x: 330, y: lane.yours },
          { x: 400, y: 52 },
          { x: 1400, y: 52 },
        ],
        from: alongYours(21),
        speed: kmh(40),
        cruise: kmh(40),
        reaction: 0.3,
        stops: [{ at: alongYours(460), hold: Infinity, rate: 6.5, after: 2.6 }],
        looks: false,
        mark: true,
      },
    ],
    seconds: 6,
    freeze: 1.2,
    outcomes: {
      brake: { change: {} },
      late: {
        change: { you: { then: undefined, brakeAt: { t: 4.1, decel: 6.5 } } },
      },
    },
    hazard: { actor: "matatu", from: 0.4, to: 2.6 },
    teach: {
      watch: "Watch the matatu and the roadside ahead",
      moments: [
        { at: 0.5, actor: "matatu", text: "A wave is a fare: it will stop" },
        { at: 3.1, actor: "matatu", text: "It brakes hard, with no signal" },
        { at: 4.6, actor: "you", text: "Watch the fare, not the lights" },
      ],
      guides: [
        { kind: "gap", behind: "you", ahead: "matatu", from: 0, to: 3.6 },
      ],
    },
  },

  /**
   * 4.5: a rural road; cows wander across ahead.
   */
  "cows-crossing": {
    label:
      "A rural road with grass on both sides. A herd of cows is grazing at the left verge ahead.",
    layout: { centre: "broken" },
    props: [
      { name: "tree-large", x: 60, y: 10 },
      { name: "tree-oak", x: 220, y: 8 },
      { name: "fence", x: 330, y: 22, heading: 90 },
      { name: "tree-round", x: 140, y: 160 },
      { name: "bush", x: 300, y: 158 },
    ],
    actors: [
      you(-100, 50, { brakeAt: { t: 1, decel: 5 } }),
      {
        id: "cow-a",
        kind: "walker",
        look: { cow: true },
        path: [
          { x: 300, y: 28 },
          { x: 296, y: 150 },
        ],
        cruise: 0.9,
        waitFor: 0.9,
        stops: [{ at: 128, hold: Infinity }],
        mark: true,
      },
      {
        id: "cow-b",
        kind: "walker",
        look: { cow: true },
        path: [
          { x: 330, y: 20 },
          { x: 326, y: 150 },
        ],
        cruise: 0.8,
        waitFor: 1.8,
        stops: [{ at: 136, hold: Infinity }],
      },
    ],
    seconds: 5,
    hazard: { actor: "cow-a", from: 0.3, to: 1.6 },
    teach: {
      watch: "Watch the verges ahead",
      moments: [
        { at: 0.4, actor: "cow-a", text: "Cows by the road go anywhere" },
        { at: 2.2, actor: "cow-b", text: "Where one goes, more follow" },
        { at: 3.7, actor: "you", text: "Stopped short: let them cross" },
      ],
    },
  },

  /**
   * 4.5: someone gets out of a parked car on the road side, and steps
   * straight out into your lane.
   */
  "door-side": {
    label:
      "A shopping street with cars parked on your side. You pass them at 40 km/h. Someone is sitting in the driver's seat of the red car ahead.",
    layout: { centre: "broken" },
    props: [
      { name: "shop", x: 80, y: 8, heading: 90 },
      { name: "block-a", x: 250, y: 6, heading: 90 },
      { name: "lamp", x: 170, y: 138, heading: 270 },
      { name: "woman-stand", x: 320, y: 140, heading: 270 },
    ],
    actors: [
      you(-30, 40, {
        path: PAST_PARKED,
        from: 370,
        brakeAt: { t: 1.7, decel: 6 },
      }),
      parked("parked-a", 120, "car-silver"),
      parked("parked-b", 250, "car-red"),
      {
        ...walk(
          "driver",
          "man",
          [
            { x: 262, y: 60 },
            { x: 262, y: 74 },
            { x: 330, y: 76 },
          ],
          1.4,
          0.9,
        ),
        mark: true,
      },
    ],
    seconds: 4.5,
    hazard: { actor: "driver", from: 0.7, to: 1.9 },
    teach: {
      watch: "Watch the parked cars on your side",
      moments: [
        { at: 0.4, actor: "driver", text: "Someone in the driver's seat" },
        { at: 1.6, actor: "driver", text: "Out, straight into your lane" },
        { at: 2.9, actor: "you", text: "Slowed at the clue: room to stop" },
      ],
    },
  },

  /**
   * 4.6 and 7.1: a trading centre. A boda pulls out of a side road on
   * the oncoming side and cuts across into your lane.
   */
  "boda-pulls-out": {
    label:
      "A busy trading centre at 40 km/h. A side road joins from the right, beside a kiosk. A boda boda waits at its mouth.",
    layout: { centre: "broken", sideRoad: { x: 260, width: 60, side: "near" } },
    props: [
      { name: "shop", x: 90, y: 8, heading: 90 },
      { name: "block-b", x: 200, y: 6, heading: 90 },
      { name: "woman-stand", x: 300, y: 30, heading: 90 },
      { name: "tree-small", x: 180, y: 166, heading: 270 },
      { name: "man-stand", x: 312, y: 142, heading: 270 },
    ],
    actors: [
      you(-40, 40, { brakeAt: { t: 1.6, decel: 6 } }),
      {
        id: "boda",
        kind: "boda",
        look: { boda: true },
        path: [
          { x: 260, y: 240 },
          { x: 260, y: 150 },
          { x: 262, y: 100 },
          { x: 300, y: 64 },
          { x: 1400, y: 64 },
        ],
        from: 90,
        speed: 0,
        cruise: kmh(20),
        waitFor: 0.6,
        looks: false,
        mark: true,
      },
    ],
    seconds: 5,
    freeze: 1.1,
    hazard: { actor: "boda", from: 0.6, to: 2.2 },
    teach: {
      watch: "Watch the boda waiting at the side road",
      moments: [
        { at: 0.5, actor: "boda", text: "Facing out, waiting for a gap" },
        { at: 1.8, actor: "boda", text: "It takes the gap in front of you" },
        { at: 3.1, actor: "you", text: "Slowed at the boda: room to stop" },
      ],
    },
  },
  /**
   * 4.2: a matatu has stopped at a stage on the other side of the road. A
   * child who got off runs out from behind it to cross, into your lane.
   */
  "wn-child-behind-matatu": {
    label:
      "A matatu has stopped on the other side of the road, at a stage, and people are getting off. You come along your side at 40 km/h.",
    layout: { centre: "broken" },
    props: [
      { name: "shop", x: 90, y: 8, heading: 90 },
      { name: "tree-round", x: 220, y: 12 },
      { name: "house-b", x: 330, y: 6, heading: 90 },
      { name: "woman-stand", x: 230, y: 140, heading: 270 },
      { name: "man-stand", x: 250, y: 142, heading: 270 },
      { name: "lamp", x: 160, y: 138, heading: 270 },
      { name: "tree-small", x: 330, y: 166, heading: 270 },
    ],
    actors: [
      you(-90, 40, { brakeAt: { t: 1.7, decel: 5 } }),
      parked("matatu", 240, "matatu", 119),
      {
        ...walk(
          "child",
          "child",
          [
            { x: 278, y: 138 },
            { x: 278, y: 30 },
          ],
          2.6,
          1.0,
        ),
        mark: true,
      },
    ],
    seconds: 5.5,
    freeze: 1.6,
    outcomes: {
      slow: { change: {} },
      keep: {
        change: {
          you: { brakeAt: undefined },
          // She sees the car at the last moment and freezes, a step short.
          child: {
            stops: [
              { at: 67, hold: 1.6 },
              { at: 114, hold: Infinity },
            ],
          },
        },
      },
    },
    hidden: ["child"],
    hazard: { actor: "child", from: 1.0, to: 2.4 },
    teach: {
      watch: "Watch the matatu and the people getting off",
      moments: [
        { at: 0.8, actor: "matatu", text: "Passengers off: some will cross" },
        { at: 2.4, actor: "child", text: "From behind it, hidden till now" },
        { at: 3.7, actor: "you", text: "Your speed decides how this ends" },
      ],
      guides: [
        {
          kind: "spot",
          x: 282,
          y: 104,
          text: "Someone can come out here",
          from: 0.2,
          to: 2.2,
        },
      ],
    },
  },

  /**
   * 4.2: a matatu waits at a stage on your side. A woman on the far
   * pavement sees it and runs across the road to catch it, in front of you.
   */
  "wn-crosses-to-matatu": {
    label:
      "A matatu waits at a stage on your side of the road, ahead. A woman on the pavement across the road is looking at it. You come along at 40 km/h.",
    layout: { centre: "broken", stage: { from: 280, to: 380 } },
    props: [
      { name: "block-a", x: 120, y: 6, heading: 90 },
      { name: "man-stand", x: 300, y: 30, heading: 90 },
      { name: "tree-round", x: 220, y: 12 },
      { name: "tree-small", x: 120, y: 166, heading: 270 },
      { name: "lamp", x: 300, y: 138, heading: 270 },
      { name: "bush", x: 360, y: 158 },
    ],
    actors: [
      you(-70, 40, { brakeAt: { t: 1.45, decel: 5 } }),
      parked("matatu", 330, "matatu", 51),
      {
        ...walk(
          "woman",
          "woman",
          [
            { x: 235, y: 140 },
            { x: 262, y: 30 },
          ],
          3,
          0.7,
        ),
        mark: true,
      },
    ],
    seconds: 5,
    freeze: 1.1,
    hazard: { actor: "woman", from: 0.7, to: 1.9 },
    teach: {
      watch: "Watch the woman and where she is looking",
      moments: [
        { at: 0.4, actor: "woman", text: "She wants that matatu" },
        { at: 1.6, actor: "woman", text: "She runs for it, across your lane" },
        { at: 3.1, actor: "you", text: "Eased off early: room to stop" },
      ],
    },
  },

  /**
   * 4.3: you wait in a queue to turn right into a side road. A boda comes
   * up the middle of the road, between your queue and the other lane.
   */
  "wn-boda-filtering": {
    label:
      "You are stopped in a slow queue, about to turn right into a side road. A boda boda is coming up fast behind you, along the middle of the road.",
    layout: { centre: "broken", sideRoad: { x: 270, width: 64, side: "near" } },
    props: [
      { name: "block-b", x: 110, y: 6, heading: 90 },
      { name: "shop", x: 300, y: 8, heading: 90 },
      { name: "tree-small", x: 150, y: 158 },
      { name: "tree-round", x: 360, y: 168, heading: 270 },
      { name: "lamp", x: 200, y: 138, heading: 270 },
    ],
    actors: [
      you(222, 0, {
        speed: 0,
        cruise: 0,
        path: [
          { x: -400, y: lane.yours },
          { x: 232, y: lane.yours },
          { x: 262, y: 104 },
          { x: 270, y: 400 },
        ],
      }),
      parked("queue-a", 320, "car-white", lane.yours),
      parked("queue-b", 140, "car-grey", lane.yours),
      {
        id: "boda",
        kind: "boda",
        look: { boda: true },
        path: [
          { x: -400, y: 86 },
          { x: 1400, y: 86 },
        ],
        from: 400 - 10,
        speed: kmh(30),
        cruise: kmh(30),
        looks: false,
        mark: true,
      },
    ],
    seconds: 5.5,
    freeze: 0.8,
    outcomes: {
      turn: { change: { you: { then: { t: 0.9, cruise: kmh(12) } } } },
      wait: { change: { you: { then: { t: 3.2, cruise: kmh(12) } } } },
    },
    hazard: { actor: "boda", from: 0.3, to: 2.2 },
    teach: {
      watch: "Watch your mirrors and the road behind you",
      moments: [
        { at: 0.4, actor: "boda", text: "A boda, up the middle of the road" },
        { at: 1.6, actor: "you", text: "Look over your right shoulder" },
        { at: 2.8, actor: "boda", text: "Right in the path of your turn" },
      ],
      guides: [
        {
          kind: "zone",
          x: 158,
          y: 74,
          w: 45,
          h: 22,
          text: "Blind spot",
          from: 1.0,
          to: 2.8,
        },
      ],
    },
  },

  /**
   * 4.4: a matatu at a stage on your side pulls out into your lane with
   * no warning, just as you come up to pass it.
   */
  "wn-matatu-pulls-out": {
    label:
      "A matatu is stopped at a stage on your side of the road. You come up behind it at 40 km/h to pass it.",
    layout: { centre: "broken", stage: { from: 200, to: 320 } },
    props: [
      { name: "shop", x: 100, y: 8, heading: 90 },
      { name: "woman-stand", x: 215, y: 30, heading: 90 },
      { name: "tree-round", x: 330, y: 12 },
      { name: "lamp", x: 150, y: 138, heading: 270 },
      { name: "bush", x: 280, y: 156 },
    ],
    actors: [
      you(-70, 40, {
        path: [
          { x: -400, y: lane.yours },
          { x: 110, y: lane.yours },
          { x: 160, y: 74 },
          { x: 1400, y: 74 },
        ],
        sees: "path",
        then: { t: 1.15, cruise: kmh(8) },
      }),
      {
        id: "matatu",
        kind: "matatu",
        look: { vehicle: "matatu" },
        path: [
          { x: -400, y: 50 },
          { x: 275, y: 50 },
          { x: 315, y: 68 },
          { x: 1400, y: 68 },
        ],
        from: alongYours(250),
        speed: 0,
        cruise: kmh(25),
        waitFor: 0.5,
        reaction: 0.2,
        looks: false,
        mark: true,
      },
    ],
    seconds: 5,
    freeze: 1.1,
    outcomes: {
      slow: { change: {} },
      keep: {
        change: {
          you: { then: undefined, brakeAt: { t: 2.4, decel: 6.5 } },
        },
      },
    },
    hazard: { actor: "matatu", from: 0.5, to: 2 },
    teach: {
      watch: "Watch the matatu at the stage",
      moments: [
        { at: 0.4, actor: "matatu", text: "Loaded up: it wants to go" },
        { at: 1.7, actor: "matatu", text: "Out it comes, with no signal" },
        { at: 2.9, actor: "matatu", text: "It will not wait for a gap" },
      ],
    },
  },

  /**
   * 4.5: a herd on a rural road, walking towards you on your verge; one
   * cow wanders out into your lane.
   */
  "wn-herd-on-road": {
    label:
      "A rural road at 50 km/h. A herder walks a few cows along the verge on your side, towards you.",
    layout: { centre: "broken" },
    props: [
      { name: "tree-large", x: 50, y: 10 },
      { name: "fence", x: 180, y: 22, heading: 90 },
      { name: "tree-oak", x: 360, y: 8 },
      { name: "tree-round", x: 120, y: 160 },
      { name: "bush", x: 260, y: 158 },
    ],
    actors: [
      you(-110, 50, { brakeAt: { t: 1, decel: 4.5 } }),
      {
        id: "cow-a",
        kind: "walker",
        look: { cow: true },
        path: [
          { x: 330, y: 32 },
          { x: 200, y: 32 },
        ],
        cruise: 0.8,
      },
      {
        id: "cow-b",
        kind: "walker",
        look: { cow: true },
        path: [
          { x: 352, y: 34 },
          { x: 318, y: 54 },
          { x: 300, y: 60 },
        ],
        cruise: 1,
        stops: [{ at: 60, hold: Infinity }],
        mark: true,
      },
      walk(
        "herder",
        "man",
        [
          { x: 400, y: 30 },
          { x: 300, y: 30 },
        ],
        0.9,
        0,
      ),
    ],
    seconds: 5,
    freeze: 1.3,
    hazard: { actor: "cow-b", from: 0.4, to: 1.9 },
    teach: {
      watch: "Watch the cows and the herder on the verge",
      moments: [
        { at: 0.4, actor: "cow-b", text: "Cows go where the grass is" },
        { at: 1.7, actor: "herder", text: "He can't stop it in time" },
        { at: 3.2, actor: "you", text: "Slow already: you stop well short" },
      ],
    },
  },

  /**
   * 4.6: a trading centre at 30 km/h: a pickup parked, a matatu at the
   * stage, a boda waiting at a side road. A child steps out between the
   * pickup and the matatu.
   */
  "wn-trading-centre": {
    label:
      "A trading centre at 30 km/h. A pickup is parked on your side, then a matatu at its stage. A boda boda waits at a side road on the right, and people stand by the shops.",
    layout: {
      centre: "broken",
      stage: { from: 250, to: 340 },
      sideRoad: { x: 150, width: 56, side: "near" },
    },
    props: [
      { name: "shop", x: 60, y: 8, heading: 90 },
      { name: "shop", x: 200, y: 8, heading: 90 },
      { name: "block-b", x: 340, y: 6, heading: 90 },
      { name: "woman-stand", x: 262, y: 30, heading: 90 },
      { name: "man-stand", x: 320, y: 28, heading: 90 },
      { name: "woman2-stand", x: 90, y: 142, heading: 270 },
      { name: "tree-small", x: 260, y: 166, heading: 270 },
      { name: "man-stand", x: 300, y: 142, heading: 270 },
    ],
    actors: [
      you(-60, 30, {
        path: [
          { x: -400, y: 72 },
          { x: 1400, y: 72 },
        ],
        from: 340,
        brakeAt: { t: 1.9, decel: 4.5 },
      }),
      parked("pickup", 150, "pickup"),
      parked("matatu", 295, "matatu", 51),
      {
        id: "boda",
        kind: "boda",
        look: { boda: true },
        path: [
          { x: 150, y: 240 },
          { x: 150, y: 150 },
        ],
        from: 70,
        speed: 0,
        cruise: 0,
        looks: false,
      },
      {
        ...walk(
          "child",
          "child",
          [
            { x: 226, y: 30 },
            { x: 226, y: 64 },
            { x: 236, y: 140 },
          ],
          2.2,
          1.3,
        ),
        mark: true,
      },
    ],
    seconds: 5.5,
    freeze: 1.4,
    hidden: ["child"],
    hazard: { actor: "child", from: 1.3, to: 2.6 },
    teach: {
      watch: "Watch the boda, the matatu and the gaps",
      moments: [
        { at: 0.6, actor: "matatu", text: "I see: a matatu at its stage" },
        { at: 1.9, actor: "child", text: "It might: someone steps out" },
        { at: 3.1, actor: "you", text: "So I: ease off, ready to stop" },
      ],
      guides: [
        {
          kind: "spot",
          x: 226,
          y: 46,
          text: "A gap you can't see into",
          from: 0.2,
          to: 1.6,
        },
      ],
    },
  },
  /**
   * Road test: at dusk on a rural road, a man walking towards you along
   * the verge on your side turns and starts across, towards the people
   * waiting on the other side.
   */
  "wn-dusk-walker": {
    label:
      "A rural road at dusk, at 50 km/h. A man in dark clothes walks along the verge on your side, towards you. Across the road, two people wait by the verge.",
    layout: { centre: "broken" },
    light: "dusk",
    props: [
      { name: "tree-large", x: 70, y: 10 },
      { name: "bush", x: 180, y: 24 },
      { name: "tree-oak", x: 370, y: 8 },
      { name: "woman-stand", x: 268, y: 146, heading: 270 },
      { name: "man-stand", x: 300, y: 150, heading: 250 },
      { name: "tree-small", x: 350, y: 166, heading: 270 },
      { name: "tree-round", x: 130, y: 160 },
    ],
    actors: [
      you(-120, 50, { brakeAt: { t: 1.3, decel: 5.5 } }),
      {
        ...walk(
          "man",
          "man",
          [
            { x: 330, y: 33 },
            { x: 296, y: 33 },
            { x: 284, y: 140 },
          ],
          1.5,
          0,
        ),
        mark: true,
      },
    ],
    seconds: 5,
    freeze: 1.6,
    hazard: { actor: "man", from: 0.8, to: 2.3 },
    teach: {
      watch: "Watch the verges in the dusk",
      moments: [
        { at: 0.5, actor: "man", text: "Dark clothes at dusk: hard to see" },
        { at: 2.3, actor: "man", text: "He turns and starts across" },
        { at: 3.8, actor: "you", text: "Eased off early: you stop short" },
      ],
    },
  },

  /**
   * Road test: a car coming the other way, tucked in close behind a lorry
   * at its speed, pulls out to overtake it, onto your side of the road.
   * The story slows and keeps left; it passes a metre off.
   */
  "wn-oncoming-overtaker": {
    label:
      "A two-way road at 40 km/h. A lorry is coming towards you in the other lane, with a car close behind it.",
    layout: { centre: "broken" },
    props: [
      { name: "tree-large", x: 60, y: 10 },
      { name: "tree-palm", x: 210, y: 12 },
      { name: "tree-round", x: 340, y: 14 },
      { name: "bush", x: 120, y: 156 },
      { name: "tree-small", x: 300, y: 160 },
    ],
    actors: [
      // Slows once it pulls out, and keeps left to make room.
      you(-120, 40, {
        path: [
          { x: -400, y: lane.yours },
          { x: 50, y: lane.yours },
          { x: 130, y: 50 },
          { x: 1400, y: 50 },
        ],
        brakeAt: { t: 1.5, decel: 4 },
      }),
      {
        id: "lorry",
        kind: "lorry",
        look: { vehicle: "lorry" },
        path: [
          { x: 1400, y: lane.oncoming },
          { x: -400, y: lane.oncoming },
        ],
        from: 1400 - 360,
        speed: kmh(30),
        cruise: kmh(30),
        looks: false,
      },
      {
        // Tucked in close behind the lorry at its speed (the clue), then out
        // into your lane to pass it, foot down.
        id: "overtaker",
        kind: "car",
        look: { vehicle: "car-red" },
        path: [
          { x: 1400, y: lane.oncoming },
          { x: 330, y: lane.oncoming },
          { x: 250, y: 80 },
          { x: -220, y: 80 },
          { x: -300, y: lane.oncoming },
          { x: -700, y: lane.oncoming },
        ],
        from: 1400 - 463,
        speed: kmh(30),
        cruise: kmh(30),
        then: { t: 0.8, cruise: kmh(60) },
        reaction: 0.2,
        looks: false,
        mark: true,
      },
    ],
    seconds: 5,
    freeze: 0.6,
    hazard: { actor: "overtaker", from: 0.6, to: 2 },
    teach: {
      watch: "Watch the lorry and what is behind it",
      moments: [
        {
          at: 0.5,
          actor: "overtaker",
          text: "Tucked in close: it may pull out",
        },
        { at: 1.6, actor: "overtaker", text: "Out it comes, into your lane" },
        { at: 3.2, actor: "you", text: "Slowed and kept left: room for it" },
      ],
    },
  },
  /**
   * Road test: a boda rides the wrong way along your side, by the kerb,
   * and swings out round a parked car into your lane.
   */
  "wn-boda-wrong-way": {
    label:
      "A town road at 40 km/h. A car is parked on your side ahead. A boda boda is coming towards you on your side of the road, the wrong way, close to the kerb.",
    layout: { centre: "broken" },
    props: [
      { name: "shop", x: 70, y: 8, heading: 90 },
      { name: "block-a", x: 260, y: 6, heading: 90 },
      { name: "lamp", x: 330, y: 138, heading: 270 },
      { name: "bush", x: 160, y: 156 },
    ],
    actors: [
      you(-80, 40, { brakeAt: { t: 1, decel: 5 } }),
      parked("parked", 200, "car-silver"),
      {
        id: "boda",
        kind: "boda",
        look: { boda: true },
        path: [
          { x: 1400, y: 46 },
          { x: 330, y: 46 },
          { x: 260, y: 80 },
          { x: 170, y: 102 },
          { x: 110, y: lane.oncoming },
          { x: -400, y: lane.oncoming },
        ],
        from: 1400 - 430,
        speed: kmh(30),
        cruise: kmh(30),
        looks: false,
        mark: true,
      },
    ],
    seconds: 5,
    freeze: 1,
    hazard: { actor: "boda", from: 0.3, to: 1.5 },
    teach: {
      watch: "Watch the boda and the parked car",
      moments: [
        { at: 0.4, actor: "boda", text: "Wrong way, on your side" },
        { at: 1.6, actor: "boda", text: "Out round the parked car, at you" },
        { at: 2.9, actor: "you", text: "Slowed early: it gets past" },
      ],
    },
  },

  // ---- Variants: the same streets, another hazard or another moment, so
  // ---- that no scored item replays a scene its lesson already played.

  /**
   * 4.1, scored after the ball hook: the same quiet street, cars parked on
   * the other side this time. A ball bounces out from between them, across
   * both lanes; a child, hidden by the cars, runs after it.
   */
  "wn-ball-across": {
    label:
      "A quiet street with cars parked on the other side of the road. Your car comes along at 30 km/h. A ball bounces out from between two of the parked cars.",
    layout: { centre: "broken" },
    props: [
      { name: "house-b", x: 70, y: 6, heading: 90 },
      { name: "tree-round", x: 170, y: 12 },
      { name: "house-a", x: 300, y: 8, heading: 90 },
      { name: "lamp", x: 120, y: 138, heading: 270 },
      { name: "bush", x: 300, y: 158 },
      { name: "tree-small", x: 370, y: 162 },
    ],
    actors: [
      you(-40, 30, { brakeAt: { t: 1.85, decel: 6 } }),
      parked("parked-a", 170, "car-white", 118),
      parked("parked-b", 236, "car-red", 118),
      {
        id: "ball",
        kind: "walker",
        look: { ball: true },
        path: [
          { x: 203, y: 126 },
          { x: 203, y: 60 },
          { x: 203, y: 22 },
        ],
        cruise: 4,
        waitFor: 1.1,
        stops: [{ at: 86, hold: Infinity }],
      },
      {
        ...walk(
          "child",
          "child",
          [
            { x: 204, y: 132 },
            { x: 204, y: 70 },
          ],
          3.2,
          1.4,
        ),
        mark: true,
      },
    ],
    seconds: 5,
    hidden: ["child"],
    hazard: { actor: "ball", from: 1.1, to: 2.4 },
    teach: {
      watch: "Watch the parked cars across the road",
      moments: [
        { at: 1.2, actor: "ball", text: "A ball: a child may follow" },
        { at: 2.4, actor: "child", text: "Hidden by the cars until now" },
        { at: 3.6, actor: "you", text: "Slowed at the ball: room to stop" },
      ],
      guides: [
        {
          kind: "spot",
          x: 203,
          y: 104,
          text: "Someone can come out here",
          from: 0.3,
          to: 1.6,
        },
      ],
    },
  },

  /**
   * 4.2, scored after the matatu hook: the same idea with another vehicle.
   * A lorry is parked across the road; a child runs out from beyond it.
   */
  "wn-child-behind-lorry": {
    label:
      "A lorry is parked on the other side of the road, and people stand on the pavement beside it. You come along your side at 40 km/h.",
    layout: { centre: "broken" },
    props: [
      { name: "block-a", x: 80, y: 6, heading: 90 },
      { name: "tree-round", x: 200, y: 12 },
      { name: "shop", x: 330, y: 8, heading: 90 },
      { name: "woman-stand", x: 222, y: 142, heading: 270 },
      { name: "man-stand", x: 262, y: 144, heading: 270 },
      { name: "tree-small", x: 120, y: 164, heading: 270 },
    ],
    actors: [
      you(-90, 40, { brakeAt: { t: 1.7, decel: 5 } }),
      {
        id: "lorry",
        kind: "lorry",
        look: { vehicle: "lorry" },
        path: [
          { x: -400, y: 116 },
          { x: 1400, y: 116 },
        ],
        from: 250 + 400,
        speed: 0,
        cruise: 0,
        looks: false,
      },
      {
        ...walk(
          "child",
          "child",
          [
            { x: 294, y: 140 },
            { x: 294, y: 30 },
          ],
          2.6,
          1.0,
        ),
        mark: true,
      },
    ],
    seconds: 5.5,
    hidden: ["child"],
    hazard: { actor: "child", from: 1.0, to: 2.8 },
    teach: {
      watch: "Watch the lorry and the people by it",
      moments: [
        { at: 0.6, actor: "lorry", text: "A lorry hides who's beyond it" },
        { at: 2.7, actor: "child", text: "Out from beyond it, unseen" },
        { at: 4.0, actor: "you", text: "Slowed at the lorry: room to stop" },
      ],
      guides: [
        {
          kind: "spot",
          x: 296,
          y: 102,
          text: "Someone can come out here",
          from: 0.2,
          to: 2.2,
        },
      ],
    },
  },

  /**
   * 4.4, scored after the waving hook: another clue that a matatu is about
   * to stop. People wait at a stage ahead, and the matatu you follow pulls
   * in, hard, with no signal.
   */
  "wn-matatu-stage-crowd": {
    label:
      "You are following a matatu at 40 km/h, a little close. Ahead on your side, people are waiting at a matatu stage.",
    layout: { centre: "solid", stage: { from: 390, to: 490 } },
    props: [
      { name: "tree-large", x: 40, y: 10 },
      { name: "shop", x: 180, y: 8, heading: 90 },
      { name: "woman-stand", x: 405, y: 30, heading: 180 },
      { name: "man-stand", x: 430, y: 28, heading: 180 },
      { name: "woman2-stand", x: 452, y: 30, heading: 180 },
      { name: "bush", x: 120, y: 156 },
      { name: "tree-small", x: 260, y: 160 },
    ],
    actors: [
      // As in "matatu-stops-anywhere": a second behind, easing off from
      // the freeze and covering the brake.
      you(-122, 40, {
        looks: false,
        then: { t: 0.45, cruise: kmh(25), rate: 2.5 },
        brakeAt: { t: 3.6, decel: 3.5 },
      }),
      {
        id: "matatu",
        kind: "matatu",
        look: { vehicle: "matatu" },
        path: [
          { x: -400, y: lane.yours },
          { x: 330, y: lane.yours },
          { x: 400, y: 52 },
          { x: 1400, y: 52 },
        ],
        from: alongYours(21),
        speed: kmh(40),
        cruise: kmh(40),
        reaction: 0.3,
        stops: [{ at: alongYours(465), hold: Infinity, rate: 6.5, after: 2.6 }],
        looks: false,
        mark: true,
      },
    ],
    seconds: 6,
    freeze: 1.2,
    outcomes: {
      brake: { change: {} },
      late: {
        change: { you: { then: undefined, brakeAt: { t: 4.1, decel: 6.5 } } },
      },
    },
    hazard: { actor: "matatu", from: 0.4, to: 2.6 },
    teach: {
      watch: "Watch the matatu and the stage ahead",
      moments: [
        {
          at: 0.5,
          actor: "matatu",
          text: "A crowd at the stage: it will stop",
        },
        { at: 3.1, actor: "matatu", text: "Hard in, with no signal" },
        { at: 4.6, actor: "you", text: "Seen early, it's only a firm brake" },
      ],
      guides: [
        { kind: "gap", behind: "you", ahead: "matatu", from: 0, to: 3.6 },
      ],
    },
  },

  /**
   * 4.4, scored after the pull-out clip: a matatu overtakes you, cuts in
   * just ahead and brakes for a stage, with no signal.
   */
  "wn-matatu-cuts-in": {
    label:
      "You drive at 30 km/h. A matatu is overtaking you on the right. Just ahead on your side, people wait at a stage.",
    layout: { centre: "broken", stage: { from: 290, to: 390 } },
    props: [
      { name: "block-b", x: 90, y: 6, heading: 90 },
      { name: "woman-stand", x: 340, y: 30, heading: 180 },
      { name: "man-stand", x: 366, y: 28, heading: 180 },
      { name: "tree-round", x: 220, y: 12 },
      { name: "lamp", x: 160, y: 138, heading: 270 },
      { name: "bush", x: 300, y: 158 },
    ],
    actors: [
      you(0, 30, { looks: false, brakeAt: { t: 1.5, decel: 4 } }),
      {
        id: "matatu",
        kind: "matatu",
        look: { vehicle: "matatu" },
        path: [
          { x: -400, y: 104 },
          { x: 160, y: 104 },
          { x: 230, y: 64 },
          { x: 270, y: 54 },
          { x: 1400, y: 54 },
        ],
        from: 400 - 30,
        speed: kmh(50),
        cruise: kmh(50),
        reaction: 0.2,
        stops: [{ at: 740, hold: Infinity, rate: 6.5, after: 1.4 }],
        looks: false,
        mark: true,
      },
    ],
    seconds: 5,
    freeze: 1.3,
    outcomes: {
      slow: { change: {} },
      keep: { change: { you: { brakeAt: { t: 2.6, decel: 6.5 } } } },
    },
    hazard: { actor: "matatu", from: 0.6, to: 1.9 },
    teach: {
      watch: "Watch the matatu passing you, and the stage",
      moments: [
        { at: 0.5, actor: "matatu", text: "It wants the stage just ahead" },
        { at: 1.8, actor: "matatu", text: "It cuts in and brakes, no signal" },
        { at: 3.2, actor: "matatu", text: "It stops dead: keep room behind" },
      ],
    },
  },

  /**
   * 4.6, scored after the trading-centre hook: the same trading centre; this
   * time the boda boda at the side road is the one that comes.
   */
  "wn-trading-centre-boda": {
    label:
      "A trading centre at 30 km/h. A pickup is parked on your side, then a matatu at its stage. A boda boda waits at a side road on the right, and people stand by the shops.",
    layout: {
      centre: "broken",
      stage: { from: 250, to: 340 },
      sideRoad: { x: 190, width: 56, side: "near" },
    },
    props: [
      { name: "shop", x: 60, y: 8, heading: 90 },
      { name: "shop", x: 200, y: 8, heading: 90 },
      { name: "block-b", x: 340, y: 6, heading: 90 },
      { name: "woman-stand", x: 262, y: 30, heading: 90 },
      { name: "man-stand", x: 320, y: 28, heading: 90 },
      { name: "woman2-stand", x: 110, y: 142, heading: 270 },
      { name: "tree-small", x: 260, y: 166, heading: 270 },
      { name: "man-stand", x: 300, y: 142, heading: 270 },
    ],
    actors: [
      you(-60, 30, {
        path: [
          { x: -400, y: 72 },
          { x: 1400, y: 72 },
        ],
        from: 340,
        brakeAt: { t: 1.7, decel: 4.5 },
      }),
      parked("pickup", 110, "pickup"),
      parked("matatu", 295, "matatu", 51),
      {
        id: "boda",
        kind: "boda",
        look: { boda: true },
        path: [
          { x: 190, y: 240 },
          { x: 190, y: 150 },
          { x: 192, y: 110 },
          { x: 230, y: 78 },
          { x: 1400, y: 76 },
        ],
        from: 75,
        speed: 0,
        cruise: kmh(18),
        waitFor: 0.3,
        looks: false,
        mark: true,
      },
    ],
    seconds: 5.5,
    hazard: { actor: "boda", from: 1.2, to: 2.4 },
    teach: {
      watch: "Watch the side road on the right",
      moments: [
        { at: 0.5, actor: "boda", text: "I see: a boda at the side road" },
        { at: 1.8, actor: "boda", text: "It might: pull out across you" },
        { at: 3.1, actor: "you", text: "So I: ease off and cover the brake" },
      ],
    },
  },

  /**
   * 4.6, the test: a school at home time, cars parked along your side; a
   * child, hidden by them, runs out between two.
   */
  "wn-school-run": {
    label:
      "A street past a school at home time. Cars are parked along your side. You come along at 30 km/h.",
    layout: { centre: "broken", school: { x: 90 } },
    props: [
      { name: "block-a", x: 60, y: 6, heading: 90 },
      { name: "tree-round", x: 160, y: 12 },
      { name: "house-b", x: 300, y: 6, heading: 90 },
      { name: "woman-stand", x: 140, y: 140, heading: 270 },
      { name: "lamp", x: 230, y: 138, heading: 270 },
      { name: "bush", x: 340, y: 158 },
    ],
    actors: [
      you(-40, 30, {
        path: PAST_PARKED,
        from: 360,
        brakeAt: { t: 1.6, decel: 6 },
      }),
      parked("parked-a", 150, "car-silver"),
      parked("parked-b", 205, "car-grey"),
      parked("parked-c", 262, "pickup"),
      {
        ...walk(
          "child",
          "child",
          [
            { x: 234, y: 24 },
            { x: 234, y: 74 },
          ],
          2.8,
          1.5,
        ),
        mark: true,
      },
    ],
    seconds: 5,
    freeze: 1.4,
    outcomes: {
      slow: { change: {} },
      keep: {
        change: {
          you: { brakeAt: undefined },
          // He sees the car at the last moment and stops, a step out.
          child: {
            stops: [
              { at: 32, hold: 1.6 },
              { at: 56, hold: Infinity },
            ],
          },
        },
      },
    },
    hidden: ["child"],
    teach: {
      watch: "Watch the parked cars by the school",
      moments: [
        { at: 0.5, actor: "parked-b", text: "Parked cars hide small children" },
        { at: 2.2, actor: "child", text: "Out between the cars, unseen" },
        { at: 3.4, actor: "you", text: "Home time: slow, ready to stop" },
      ],
      guides: [
        {
          kind: "spot",
          x: 234,
          y: 50,
          text: "A child can come out here",
          from: 0.2,
          to: 1.8,
        },
      ],
    },
  },

  /**
   * Road test: dusk on a rural road. A child on the verge across the road
   * sees his mother waiting on your side, and runs across to her.
   */
  "wn-dusk-child": {
    label:
      "A rural road at dusk, at 50 km/h. A child stands on the verge across the road. On your side, a woman waits by a gate.",
    layout: { centre: "broken" },
    light: "dusk",
    props: [
      { name: "tree-oak", x: 60, y: 8 },
      { name: "fence", x: 200, y: 22, heading: 90 },
      { name: "woman-stand", x: 300, y: 30, heading: 270 },
      { name: "tree-large", x: 370, y: 10 },
      { name: "bush", x: 140, y: 158 },
      { name: "tree-small", x: 340, y: 166, heading: 270 },
    ],
    actors: [
      you(-120, 50, { brakeAt: { t: 1.3, decel: 5.5 } }),
      {
        ...walk(
          "child",
          "child",
          [
            { x: 290, y: 148 },
            { x: 290, y: 34 },
          ],
          2.4,
          1.0,
        ),
        mark: true,
      },
    ],
    seconds: 5.5,
    freeze: 0.9,
    hazard: { actor: "child", from: 0.9, to: 2.3 },
    teach: {
      watch: "Watch the child and who is across the road",
      moments: [
        { at: 0.4, actor: "child", text: "His mother waits on your side" },
        { at: 1.6, actor: "child", text: "He runs straight across to her" },
        { at: 3.6, actor: "you", text: "Slowed at the clue: room to spare" },
      ],
    },
  },

  /**
   * Road test: a boda boda waiting at a stage on your side pulls out into
   * your lane without looking back.
   */
  "wn-boda-at-stage": {
    label:
      "A boda boda waits at a stage on your side of the road, ahead, facing the way you are going. You come up at 40 km/h.",
    layout: { centre: "broken", stage: { from: 200, to: 320 } },
    props: [
      { name: "shop", x: 110, y: 8, heading: 90 },
      { name: "man-stand", x: 230, y: 28, heading: 90 },
      { name: "tree-round", x: 340, y: 12 },
      { name: "lamp", x: 150, y: 138, heading: 270 },
      { name: "bush", x: 280, y: 156 },
    ],
    actors: [
      you(-70, 40, {
        path: [
          { x: -400, y: lane.yours },
          { x: 110, y: lane.yours },
          { x: 160, y: 74 },
          { x: 1400, y: 74 },
        ],
        sees: "path",
        then: { t: 1.15, cruise: kmh(8) },
      }),
      {
        id: "boda",
        kind: "boda",
        look: { boda: true },
        path: [
          { x: -400, y: 48 },
          { x: 262, y: 48 },
          { x: 292, y: 66 },
          { x: 1400, y: 66 },
        ],
        from: alongYours(248),
        speed: 0,
        cruise: kmh(22),
        waitFor: 1.0,
        reaction: 0.2,
        looks: false,
        mark: true,
      },
    ],
    seconds: 5,
    freeze: 0.9,
    hazard: { actor: "boda", from: 1.0, to: 2.2 },
    teach: {
      watch: "Watch the boda at the stage",
      moments: [
        { at: 0.5, actor: "boda", text: "A boda at the stage: it may go" },
        { at: 1.8, actor: "boda", text: "Out it comes, without looking" },
        { at: 3.1, actor: "you", text: "Eased off: room for it to go" },
      ],
    },
  },
} satisfies Record<string, StreetScene>;
