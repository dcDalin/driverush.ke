/**
 * The street scenes of the "bad-conditions" chapter (`street.ts` says how one is
 * written; `helpers.ts` has your car, parked cars and people walking).
 *
 * For now it also holds the scenes of chapters 11 ("your-car", named
 * `car-`) and 12 ("at-a-crash", named `crash-`), so they are registered
 * with the rest; each can move to a file of its own when `scenes.ts`
 * lists it.
 */
import { lane, parked, walk, you } from "../helpers";
import {
  alongOncoming,
  alongYours,
  kmh,
  ONCOMING,
  type StreetScene,
} from "../street";

/** Wet tar: the tyres' grip (`sim/drive.ts`; dry tar is about 0.8). */
const WET = 0.5;
/** Tyres worn smooth, on a wet road. */
const WORN_WET = 0.25;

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
        // Waiting a little back from the mouth, on the outside of your
        // turn: where a car that runs wide ends up.
        path: [
          { x: 310, y: -200 },
          { x: 310, y: 30 },
        ],
        from: 212,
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
    teach: {
      watch: "Watch the turn on your left and who waits there",
      moments: [
        { at: 0.5, actor: "you", text: "Wet tar: half the grip" },
        { at: 1.7, actor: "you", text: "Slow here, on the straight" },
        { at: 3.0, actor: "boda", text: "On the outside, where skids go" },
      ],
    },
  },

  /**
   * 10.4 (a variant of the wet turn, for the scored question): the same
   * rain and the same left turn, but a car waits at the side road's mouth
   * to come out. Too fast into the turn, the front tyres slide and the
   * car runs wide into it.
   */
  "bad-wet-turn-car": {
    label:
      "Rain on a road through a small town. You are coming up to a left turn into a side road at 40 km/h. A white car waits in the side road to come out.",
    layout: { centre: "broken", sideRoad: { x: 300, width: 64, side: "far" } },
    props: [
      { name: "shop", x: 90, y: 8, heading: 90 },
      { name: "tree-small", x: 200, y: 14 },
      // Clear of the corner: a car knocked across the side road's mouth
      // must not be shoved into it.
      { name: "block-b", x: 400, y: 6, heading: 90 },
      { name: "lamp", x: 150, y: 138, heading: 270 },
      { name: "bush", x: 260, y: 158 },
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
        id: "car",
        kind: "car",
        look: { vehicle: "car-white" },
        path: [
          { x: 318, y: -200 },
          { x: 318, y: 30 },
        ],
        from: 210,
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
    teach: {
      watch: "Watch the turn ahead and the car waiting in it",
      moments: [
        { at: 0.5, actor: "you", text: "Rain: the tyres grip half as well" },
        { at: 1.7, actor: "you", text: "Slow before the turn, not in it" },
        { at: 3.0, actor: "car", text: "Right where a wide turn ends" },
      ],
    },
  },

  /**
   * 10.1: an unlit road at night. A car comes the other way, lights on;
   * a man in dark clothes walks on the verge on your side, back to you,
   * then turns and starts across. Ease off as the lights reach you and
   * you stop short; hold your speed past the glare and you reach him.
   */
  "bad-night-walker": {
    label:
      "An unlit road at night, at 50 km/h on dipped lights. A car comes the other way with its lights on. A man in dark clothes walks along the verge on your side, with his back to you.",
    layout: { centre: "broken" },
    light: "dusk",
    props: [
      { name: "tree-large", x: 60, y: 10 },
      { name: "bush", x: 170, y: 24 },
      { name: "tree-oak", x: 380, y: 8 },
      { name: "tree-round", x: 120, y: 160 },
      { name: "tree-small", x: 330, y: 166, heading: 270 },
    ],
    actors: [
      you(-120, 50, { brakeAt: { t: 1.3, decel: 5.5 } }),
      {
        id: "car",
        kind: "car",
        look: { vehicle: "car-white" },
        path: ONCOMING,
        from: alongOncoming(470),
        speed: kmh(50),
        cruise: kmh(50),
        looks: false,
      },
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
    freeze: 1.2,
    outcomes: {
      slow: { change: {} },
      keep: { change: { you: { brakeAt: undefined } } },
    },
    teach: {
      watch: "Watch the road past the oncoming lights",
      moments: [
        { at: 0.6, actor: "man", text: "On your verge, back to you" },
        { at: 1.8, actor: "car", text: "Its glare hides your side" },
        { at: 3.0, actor: "man", text: "Dark clothes show up late" },
      ],
    },
  },

  /**
   * 10.2: rain has just started. You follow a matatu at the gap you keep
   * in the dry; it stops hard for someone waving. You brake as soon as
   * it does, as you would in the dry, and the wet road gives you almost
   * nothing to spare.
   */
  "bad-wet-matatu": {
    label:
      "Rain has just started on a busy road. You follow a matatu at 50 km/h, at the gap you keep on a dry day. Ahead, a man at the roadside waves it down.",
    layout: { centre: "solid" },
    props: [
      { name: "tree-large", x: 40, y: 10 },
      { name: "shop", x: 180, y: 8, heading: 90 },
      { name: "man-stand", x: 455, y: 30, heading: 180 },
      { name: "tree-round", x: 380, y: 14 },
      { name: "bush", x: 120, y: 156 },
      { name: "lamp", x: 260, y: 138, heading: 270 },
    ],
    actors: [
      // A dry-day gap: 1.2 s. You brake a reaction time after its brake
      // lights come on.
      you(-155, 50, {
        grip: WET,
        looks: false,
        brakeAt: { t: 2.6, decel: 6.5 },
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
        from: alongYours(81),
        speed: kmh(50),
        cruise: kmh(50),
        reaction: 0.3,
        stops: [{ at: alongYours(465), hold: Infinity, rate: 6.5, after: 1.3 }],
        looks: false,
        mark: true,
      },
    ],
    seconds: 6,
    freeze: 1.4,
    teach: {
      watch: "Watch the matatu and the man at the roadside",
      moments: [
        { at: 0.6, actor: "matatu", text: "A man waves: it will stop here" },
        { at: 2.7, actor: "you", text: "Braking at once, as on a dry day" },
        { at: 4.2, actor: "you", text: "Wet tar: same brakes, more road" },
      ],
      guides: [
        { kind: "gap", behind: "you", ahead: "matatu", from: 0, to: 2.6 },
      ],
    },
  },

  /**
   * Road test 10: a trading centre at night. A boda boda with no lights
   * waits in the dark at the mouth of a side road on the right, then
   * pulls out across your lane.
   */
  "bad-dusk-boda": {
    label:
      "A trading centre at night, at 40 km/h. A side road joins from the right, beside a closed kiosk. In the dark at its mouth, a boda boda with no lights on.",
    layout: { centre: "broken", sideRoad: { x: 260, width: 60, side: "near" } },
    light: "dusk",
    props: [
      { name: "shop", x: 90, y: 8, heading: 90 },
      { name: "tree-round", x: 200, y: 12 },
      { name: "lamp", x: 360, y: 24, heading: 90 },
      { name: "tree-small", x: 180, y: 166, heading: 270 },
      { name: "bush", x: 330, y: 156 },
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
    hazard: { actor: "boda", from: 0.6, to: 2.2 },
    teach: {
      watch: "Watch the dark side road on your right",
      moments: [
        { at: 0.7, actor: "boda", text: "A boda in the dark, no lights" },
        { at: 2.0, actor: "boda", text: "Moving: it will cross your lane" },
        { at: 3.3, actor: "you", text: "Slowed early: room as it crosses" },
      ],
    },
  },

  // ---- chapter 11, your car ------------------------------------------------

  /**
   * 11.1: your brake lights do not work, and nobody checked. You stop for
   * a woman at a zebra; the matatu close behind sees you slow only from
   * the gap closing, a second late, and stops a hand's width from you.
   */
  "car-no-brake-lights": {
    label:
      "A town street at 40 km/h, a zebra crossing ahead. A matatu follows close behind you. Your car's brake lights do not work. A woman waits at the far end of the zebra.",
    layout: { centre: "broken", zebra: { x: 250, width: 30 } },
    props: [
      { name: "shop", x: 80, y: 8, heading: 90 },
      { name: "block-a", x: 340, y: 6, heading: 90 },
      { name: "lamp", x: 180, y: 138, heading: 270 },
      { name: "bush", x: 330, y: 156 },
    ],
    actors: [
      you(-20, 40, { looks: false, brakeAt: { t: 1.0, decel: 5 } }),
      {
        id: "matatu",
        kind: "matatu",
        look: { vehicle: "matatu" },
        path: [
          { x: -400, y: lane.yours },
          { x: 1400, y: lane.yours },
        ],
        from: alongYours(-150),
        speed: kmh(40),
        cruise: kmh(40),
        headway: 0.8,
        reaction: 0.9,
        mark: true,
      },
      walk(
        "woman",
        "woman",
        [
          { x: 265, y: 28 },
          { x: 265, y: 142 },
        ],
        1.3,
        0.6,
      ),
    ],
    seconds: 5,
    freeze: 1.3,
    teach: {
      watch: "Watch the matatu behind you as you stop",
      moments: [
        { at: 1.2, actor: "you", text: "Braking: no red lights show" },
        { at: 2.4, actor: "matatu", text: "It sees you slow a second late" },
        { at: 3.6, actor: "you", text: "Check the lights before you go" },
      ],
      guides: [
        { kind: "gap", behind: "matatu", ahead: "you", from: 0, to: 3.4 },
      ],
    },
  },

  /**
   * Road test 11: a wet road, and your tyres are worn smooth. You follow
   * a matatu. Drop back now and you stop in time when it stops hard;
   * keep your usual gap and the worn tyres cannot stop you in it.
   */
  "car-worn-tyres": {
    label:
      "Light rain on a busy road. You follow a matatu at 40 km/h, at your usual gap. Your front tyres are worn smooth. Ahead, a woman at the roadside waves the matatu down.",
    layout: { centre: "solid" },
    props: [
      { name: "tree-large", x: 40, y: 10 },
      { name: "tree-palm", x: 170, y: 12 },
      { name: "woman2-stand", x: 470, y: 30, heading: 180 },
      { name: "bush", x: 120, y: 156 },
      { name: "tree-small", x: 260, y: 160 },
    ],
    actors: [
      // Your usual gap, 1.4 s. Dropping back starts at the freeze (the
      // decision a reaction time before it shows).
      you(-116, 40, {
        grip: WORN_WET,
        looks: false,
        then: { t: 0.4, cruise: kmh(15), rate: 2.5 },
        brakeAt: { t: 2.9, decel: 6.5 },
      }),
      {
        id: "matatu",
        kind: "matatu",
        look: { vehicle: "matatu" },
        path: [
          { x: -400, y: lane.yours },
          { x: 340, y: lane.yours },
          { x: 410, y: 52 },
          { x: 1400, y: 52 },
        ],
        from: alongYours(83),
        speed: kmh(40),
        cruise: kmh(40),
        grip: WET,
        reaction: 0.3,
        stops: [{ at: alongYours(490), hold: Infinity, rate: 4.5, after: 1.9 }],
        looks: false,
        mark: true,
      },
    ],
    seconds: 6,
    freeze: 1.15,
    outcomes: {
      back: { change: {} },
      same: {
        change: { you: { then: undefined, brakeAt: { t: 3.1, decel: 6.5 } } },
      },
    },
    teach: {
      watch: "Watch the matatu and the woman ahead of it",
      moments: [
        { at: 0.6, actor: "matatu", text: "Waved down: a stop is coming" },
        { at: 1.6, actor: "you", text: "Worn tyres, wet road: little grip" },
        { at: 3.6, actor: "you", text: "Smooth tyres need far more road" },
      ],
      guides: [
        { kind: "gap", behind: "you", ahead: "matatu", from: 0, to: 3.4 },
      ],
    },
  },

  /**
   * Road test 11: your right indicator bulb has blown, and nobody checked.
   * You slow to turn right into a side road; the boda boda behind sees no
   * signal, takes you for someone slowing down, and pulls out to pass you
   * on the right just as you turn across.
   */
  "car-dead-indicator": {
    label:
      "A two-way road at 40 km/h. You want the side road on your right, just ahead. A boda boda follows you. Your right indicator bulb has blown.",
    layout: { centre: "broken", sideRoad: { x: 300, width: 64, side: "near" } },
    props: [
      { name: "block-a", x: 100, y: 6, heading: 90 },
      { name: "tree-round", x: 240, y: 12 },
      { name: "shop", x: 370, y: 8, heading: 90 },
      { name: "tree-small", x: 120, y: 160 },
      { name: "bush", x: 380, y: 158 },
    ],
    actors: [
      // Slowing gently to turn, with no signal showing.
      you(-110, 40, {
        looks: false,
        then: { t: 0.3, cruise: kmh(22), rate: 2.5 },
        path: [
          { x: -400, y: lane.yours },
          { x: 250, y: lane.yours },
          { x: 310, y: 104 },
          { x: 316, y: 240 },
        ],
      }),
      {
        // Behind you in your lane at the freeze; it pulls out to pass only
        // after it.
        id: "boda",
        kind: "boda",
        look: { boda: true },
        path: [
          { x: -400, y: lane.yours },
          { x: 160, y: lane.yours },
          { x: 230, y: lane.oncoming },
          { x: 1400, y: lane.oncoming },
        ],
        from: alongYours(-160),
        speed: kmh(42),
        cruise: kmh(42),
        enters: 1.8,
        looks: false,
        // It sees you cross its path only once you turn, and brakes hard.
        brakeAt: { t: 4.8, decel: 7 },
        mark: true,
      },
    ],
    seconds: 6,
    freeze: 3.5,
    teach: {
      watch: "Watch the boda behind you as you slow",
      moments: [
        { at: 1.6, actor: "you", text: "Slowing, but no signal shows" },
        { at: 3.3, actor: "boda", text: "He sees only a car slowing" },
        { at: 5.0, actor: "boda", text: "Your turn crosses his path" },
      ],
    },
  },

  // ---- chapter 12, at a crash ----------------------------------------------

  /**
   * 12.1: a crash on the far side of the road. A man on your side runs
   * straight across to help, without looking, into your path.
   */
  "crash-run-across": {
    label:
      "A main road at 50 km/h. On the other side of the road, a car has run into the back of a matatu. A man on the pavement on your side sees it.",
    layout: { centre: "broken" },
    props: [
      { name: "tree-large", x: 60, y: 10 },
      { name: "shop", x: 180, y: 8, heading: 90 },
      { name: "man-stand", x: 360, y: 146, heading: 0 },
      { name: "woman-stand", x: 300, y: 150, heading: 0 },
      { name: "tree-small", x: 120, y: 160 },
    ],
    actors: [
      you(-120, 50, { brakeAt: { t: 1.34, decel: 6 } }),
      parked("wreck-matatu", 300, "matatu", 118),
      parked("wreck-car", 352, "car-silver", 116),
      {
        ...walk(
          "man",
          "man",
          [
            { x: 250, y: 30 },
            { x: 262, y: 104 },
          ],
          3,
          0.6,
        ),
        // He sees your car only once he is in your lane, and freezes.
        stops: [
          { at: 33, hold: 1.6 },
          { at: 81, hold: Infinity },
        ],
        mark: true,
      },
    ],
    seconds: 5,
    freeze: 1.2,
    teach: {
      watch: "Watch the man on the pavement on your side",
      moments: [
        { at: 0.7, actor: "man", text: "Eyes on the crash, not the road" },
        { at: 1.9, actor: "man", text: "He sees you too late: he freezes" },
        { at: 3.4, actor: "you", text: "One crash nearly made two" },
      ],
    },
  },

  /**
   * Road test 12: you pass a crash on the far side. Onlookers stand at
   * the centre line; one steps back into your lane to get a better look.
   */
  "crash-onlookers": {
    label:
      "A main road at 40 km/h. Ahead on the other side, a car is crashed against a lorry, and a small crowd has gathered. Some of them stand in the road.",
    layout: { centre: "broken" },
    props: [
      { name: "tree-round", x: 60, y: 12 },
      { name: "block-a", x: 200, y: 6, heading: 90 },
      { name: "man-stand", x: 300, y: 92, heading: 180 },
      { name: "woman2-stand", x: 330, y: 94, heading: 180 },
      { name: "tree-small", x: 120, y: 160 },
      { name: "bush", x: 380, y: 156 },
    ],
    actors: [
      you(-60, 40, { brakeAt: { t: 1.6, decel: 5.5 } }),
      {
        id: "lorry",
        kind: "lorry",
        look: { vehicle: "lorry" },
        path: [
          { x: -400, y: 122 },
          { x: 1400, y: 122 },
        ],
        from: alongYours(330),
        speed: 0,
        cruise: 0,
        looks: false,
      },
      parked("wreck-car", 250, "car-red", 118),
      {
        ...walk(
          "woman",
          "woman",
          [
            { x: 276, y: 90 },
            { x: 272, y: 58 },
          ],
          1.2,
          0.8,
        ),
        mark: true,
      },
    ],
    seconds: 5,
    hazard: { actor: "woman", from: 0.8, to: 2.3 },
    teach: {
      watch: "Watch the people standing in the road",
      moments: [
        { at: 0.9, actor: "woman", text: "Watching the crash, not you" },
        { at: 2.2, actor: "woman", text: "Stepping back into your lane" },
        { at: 3.4, actor: "you", text: "Slowed for the crowd: room to stop" },
      ],
    },
  },
} satisfies Record<string, StreetScene>;
