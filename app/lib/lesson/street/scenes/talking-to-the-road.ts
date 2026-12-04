/**
 * Chapter 6, "Talking to the road": mirrors, the blind spot and signals.
 * What the driver behind can and cannot know, and what a signal at the
 * wrong moment tells the driver waiting to pull out.
 */
import { lane, you } from "../helpers";
import { alongYours, kmh, type StreetScene } from "../street";

export const scenes = {
  /**
   * 6.1: you brake and turn left into a side road with no warning; the
   * car close behind you has to stop hard. With MSM you slow early and
   * gently, and it slows with you.
   */
  "talk-turn-no-warning": {
    label:
      "You drive at 40 km/h with a car close behind you. You want the side road on your left, just ahead.",
    layout: { centre: "broken", sideRoad: { x: 300, width: 64, side: "far" } },
    props: [
      { name: "block-a", x: 120, y: 6, heading: 90 },
      { name: "tree-round", x: 380, y: 10 },
      { name: "lamp", x: 200, y: 138, heading: 270 },
      { name: "tree-small", x: 90, y: 158 },
      { name: "tree-round", x: 320, y: 168, heading: 270 },
    ],
    actors: [
      you(-40, 40, {
        path: [
          { x: -400, y: lane.yours },
          { x: 262, y: lane.yours },
          { x: 292, y: 40 },
          { x: 300, y: -200 },
        ],
        brakeAt: { t: 1.9, decel: 6.5 },
      }),
      {
        id: "behind",
        kind: "car",
        look: { vehicle: "car-grey" },
        path: [
          { x: -400, y: lane.yours },
          { x: 1400, y: lane.yours },
        ],
        from: 400 - 215,
        speed: kmh(40),
        cruise: kmh(40),
        headway: 0.8,
        reaction: 0.75,
        mark: true,
      },
    ],
    seconds: 6,
    freeze: 0.3,
    outcomes: {
      sudden: { change: {} },
      msm: {
        change: {
          you: {
            brakeAt: undefined,
            // Eases off gently from the freeze to a turning speed.
            then: { t: 0.3, cruise: kmh(15), rate: 2.5 },
          },
          // He sees the signal and the slowing, and drops back.
          behind: { headway: 1.5, then: { t: 0.3, cruise: kmh(22), rate: 2 } },
        },
      },
    },
    signals: [{ actor: "you", side: "left", from: 0.4, to: 6, in: ["msm"] }],
    teach: {
      watch: "Watch the car close behind you",
      moments: [
        { at: 2, actor: "you", text: "Brake lights: his first warning" },
        { at: 3.3, actor: "behind", text: "Too late now to slow gently" },
        { at: 4.6, actor: "behind", text: "Half a metre from your boot" },
      ],
      guides: [
        { kind: "gap", behind: "behind", ahead: "you", from: 0, to: 1.5 },
      ],
    },
  },

  /**
   * 6.2: you are parked at the kerb and about to move off. A boda comes up
   * behind you, beside your back door: in no mirror.
   */
  "talk-pull-out-boda": {
    label:
      "You are parked at the kerb, about to move off. A boda boda is coming up from behind you, close to your car.",
    layout: { centre: "broken" },
    props: [
      { name: "shop", x: 120, y: 8, heading: 90 },
      { name: "tree-round", x: 300, y: 12 },
      { name: "lamp", x: 240, y: 138, heading: 270 },
      { name: "bush", x: 80, y: 156 },
    ],
    actors: [
      you(195, 0, {
        speed: 0,
        cruise: 0,
        path: [
          { x: -400, y: 50 },
          { x: 200, y: 50 },
          { x: 245, y: lane.yours },
          { x: 1400, y: lane.yours },
        ],
        from: 195 + 400,
      }),
      {
        id: "boda",
        kind: "boda",
        look: { boda: true },
        path: [
          { x: -400, y: 74 },
          { x: 1400, y: 74 },
        ],
        from: 400 - 40,
        speed: kmh(25),
        cruise: kmh(25),
        looks: false,
        mark: true,
      },
    ],
    seconds: 5,
    freeze: 0.8,
    outcomes: {
      go: { change: { you: { then: { t: 0.9, cruise: kmh(20) } } } },
      look: { change: { you: { then: { t: 3.2, cruise: kmh(20) } } } },
    },
    hazard: { actor: "boda", from: 0.5, to: 2.2 },
    signals: [{ actor: "you", side: "right", from: 0, to: 5 }],
    teach: {
      watch: "Watch the road behind you, on your right",
      moments: [
        { at: 0.9, actor: "boda", text: "Close and coming: wait for it" },
        { at: 2.8, actor: "boda", text: "Blind spot: turn your head" },
        { at: 4.1, actor: "boda", text: "Let it pass, then go" },
      ],
    },
  },

  /**
   * 6.3: you signal left for a turning beyond the side road on your left.
   * The driver waiting there reads your signal as a turn into his road,
   * and pulls out in front of you.
   */
  "talk-early-signal": {
    label:
      "You are signalling left at 40 km/h, for a turning further on. A car waits at the mouth of a side road on your left, before your turning.",
    layout: { centre: "broken", sideRoad: { x: 230, width: 60, side: "far" } },
    props: [
      { name: "house-a", x: 90, y: 6, heading: 90 },
      { name: "tree-round", x: 330, y: 12 },
      { name: "lamp", x: 160, y: 138, heading: 270 },
      { name: "tree-small", x: 300, y: 166, heading: 270 },
    ],
    actors: [
      you(-60, 40, { brakeAt: { t: 1.5, decel: 6 } }),
      {
        id: "waiting",
        kind: "car",
        look: { vehicle: "car-blue" },
        path: [
          { x: 222, y: -200 },
          { x: 222, y: 18 },
          { x: 262, y: lane.yours },
          { x: 1400, y: lane.yours },
        ],
        from: 210,
        speed: 0,
        cruise: kmh(20),
        waitFor: 0.9,
        reaction: 0.2,
        looks: false,
        mark: true,
      },
    ],
    seconds: 5,
    freeze: 1,
    hazard: { actor: "waiting", from: 0.9, to: 1.9 },
    signals: [{ actor: "you", side: "left", from: 0, to: 5 }],
    teach: {
      watch: "Watch the car waiting in the side road",
      moments: [
        { at: 0.5, actor: "waiting", text: "Your signal points at his road" },
        { at: 1.7, actor: "waiting", text: "So he takes it as his gap" },
        { at: 3, actor: "you", text: "Signal only for your turning" },
      ],
    },
  },

  /**
   * 6.1, scored after the left-turn hook: the same moment on the other
   * side. You want the side road on your right, a car close behind you.
   */
  "talk-right-turn-behind": {
    label:
      "You drive at 40 km/h with a car close behind you. You want the side road on your right, just ahead.",
    layout: { centre: "broken", sideRoad: { x: 300, width: 64, side: "near" } },
    props: [
      { name: "shop", x: 100, y: 8, heading: 90 },
      { name: "block-b", x: 300, y: 6, heading: 90 },
      { name: "lamp", x: 180, y: 138, heading: 270 },
      { name: "tree-small", x: 90, y: 160 },
      { name: "tree-round", x: 370, y: 166, heading: 270 },
    ],
    actors: [
      you(-40, 40, {
        path: [
          { x: -400, y: lane.yours },
          { x: 268, y: lane.yours },
          { x: 296, y: 104 },
          { x: 300, y: 400 },
        ],
        brakeAt: { t: 1.9, decel: 6.5 },
      }),
      {
        id: "behind",
        kind: "car",
        look: { vehicle: "car-silver" },
        path: [
          { x: -400, y: lane.yours },
          { x: 1400, y: lane.yours },
        ],
        from: 400 - 215,
        speed: kmh(40),
        cruise: kmh(40),
        headway: 0.8,
        reaction: 0.75,
        mark: true,
      },
    ],
    seconds: 6,
    freeze: 0.3,
    outcomes: {
      sudden: { change: {} },
      msm: {
        change: {
          you: {
            brakeAt: undefined,
            // Eases off gently from the freeze to a turning speed.
            then: { t: 0.3, cruise: kmh(15), rate: 2.5 },
          },
          // He sees the signal and the slowing, and drops back.
          behind: { headway: 1.5, then: { t: 0.3, cruise: kmh(22), rate: 2 } },
        },
      },
    },
    signals: [{ actor: "you", side: "right", from: 0.4, to: 6, in: ["msm"] }],
    teach: {
      watch: "Keep an eye on the car behind you",
      moments: [
        { at: 2, actor: "behind", text: "He knows only what he sees" },
        { at: 3.3, actor: "behind", text: "He brakes once he sees you slow" },
      ],
      guides: [
        { kind: "gap", behind: "behind", ahead: "you", from: 0, to: 1.5 },
      ],
    },
  },

  /**
   * 6.3, scored after the early-signal hook: the other side of the same
   * mistake. You wait to pull out of a side road; a car coming from your
   * right signals left, but its turning is further on, and it drives
   * straight past your road.
   */
  "talk-misleading-signal": {
    label:
      "You wait at the mouth of a side road, to turn left onto the main road. A car comes along the main road from your right at 40 km/h, signalling left.",
    layout: { centre: "broken", sideRoad: { x: 230, width: 60, side: "far" } },
    props: [
      { name: "house-b", x: 90, y: 6, heading: 90 },
      { name: "tree-round", x: 330, y: 12 },
      { name: "lamp", x: 160, y: 138, heading: 270 },
      { name: "tree-small", x: 300, y: 166, heading: 270 },
    ],
    actors: [
      you(0, 0, {
        speed: 0,
        cruise: 0,
        path: [
          { x: 222, y: -200 },
          { x: 222, y: 18 },
          { x: 262, y: lane.yours },
          { x: 1400, y: lane.yours },
        ],
        from: 210,
      }),
      {
        id: "signaller",
        kind: "car",
        look: { vehicle: "car-red" },
        path: [
          { x: -400, y: lane.yours },
          { x: 1400, y: lane.yours },
        ],
        from: 400 - 120,
        speed: kmh(40),
        cruise: kmh(40),
        reaction: 0.75,
        mark: true,
      },
    ],
    seconds: 6.5,
    freeze: 0.9,
    outcomes: {
      // You pull out at the freeze (the decision a reaction time before it
      // shows), sure it is turning, into its path: it sees you come out,
      // stops hard just short of your back bumper, then follows you.
      go: {
        change: {
          you: { then: { t: 0.15, cruise: kmh(20) }, looks: false },
          signaller: {
            stops: [{ at: alongYours(238), hold: 0.6, rate: 7, after: 1.5 }],
          },
        },
      },
      wait: { change: { you: { then: { t: 4, cruise: kmh(20) } } } },
    },
    signals: [{ actor: "signaller", side: "left", from: 0, to: 5 }],
    teach: {
      watch: "Watch the red car coming from your right",
      moments: [
        { at: 0.5, actor: "signaller", text: "Signalling left: but where to?" },
        { at: 1.9, actor: "signaller", text: "A signal is not a turn" },
        { at: 3.2, actor: "signaller", text: "Its turning was further on" },
      ],
    },
  },
} satisfies Record<string, StreetScene>;
