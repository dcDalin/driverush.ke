/**
 * The street scenes of the "signs-and-signals" chapter (`street.ts` says how one is
 * written; `helpers.ts` has your car, parked cars and people walking).
 * Each warning sign gets its own street, so no scored question replays a
 * scene the learner has already watched: the children of 2.3's hook, the
 * cattle of its tap, and the road test's zebra and school.
 */
import { walk, you } from "../helpers";
import { alongYours, kmh, type StreetScene } from "../street";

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
      you(-100, 50, {
        then: { t: 0.6, cruise: kmh(25) },
        brakeAt: { t: 2, decel: 4 },
      }),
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
    seconds: 8,
    freeze: 0.6,
    outcomes: {
      slow: { change: {} },
      keep: {
        seconds: 5,
        change: {
          you: { stops: undefined, looks: true },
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
    teach: {
      watch: "Watch the pavement on your side of the road",
      moments: [
        { at: 0.9, actor: "child", text: "Children by the road: the clue" },
        { at: 2.1, actor: "child", text: "The sign warned you of her" },
        { at: 3.4, actor: "you", text: "Your speed at the sign decided it" },
      ],
    },
  },
  /**
   * 2.3's tap: a rural road just past a "Cattle crossing ahead" sign, at
   * 50 km/h. Cows graze at the far verge; one walks out into your lane, a
   * herder boy behind it. The story eases off and stops short.
   */
  "signs-cattle-ahead": {
    label:
      "A rural road with grass on both sides, just past a cattle crossing sign. Cows graze at the verge on your side ahead, with a herder boy.",
    layout: { centre: "broken" },
    props: [
      { name: "tree-oak", x: 70, y: 8 },
      { name: "fence", x: 170, y: 20, heading: 90 },
      { name: "tree-large", x: 360, y: 10 },
      { name: "bush", x: 120, y: 158 },
      { name: "tree-round", x: 260, y: 162 },
    ],
    actors: [
      you(-100, 50, { brakeAt: { t: 1.2, decel: 5 } }),
      {
        id: "cow-a",
        kind: "walker",
        look: { cow: true },
        path: [
          { x: 305, y: 24 },
          { x: 309, y: 150 },
        ],
        cruise: 1,
        waitFor: 1,
        stops: [{ at: 120, hold: Infinity }],
        mark: true,
      },
      {
        id: "cow-b",
        kind: "walker",
        look: { cow: true },
        path: [
          { x: 320, y: 18 },
          { x: 340, y: 22 },
        ],
        cruise: 0.4,
        waitFor: 0.5,
      },
      walk(
        "herder",
        "child",
        [
          { x: 275, y: 14 },
          { x: 287, y: 30 },
        ],
        0.8,
        1.6,
      ),
    ],
    seconds: 5,
    hazard: { actor: "cow-a", from: 1, to: 2.4 },
    teach: {
      moments: [
        { at: 1.1, actor: "cow-a", text: "It turns for the road: brake" },
        { at: 2.5, actor: "cow-a", text: "Cows don't wait for cars" },
        { at: 3.8, actor: "you", text: "Stopped short, with room to spare" },
      ],
    },
  },

  /**
   * Road test: a town street just past a "Pedestrian crossing" sign, at
   * 50 km/h. A woman waits at the far end of the zebra and steps onto it.
   * The story eases off from the freeze, stops a metre before the stripes
   * and waits till she is past the middle of the road; "keep" holds 50,
   * and she stops a step out, only just.
   */
  "signs-zebra-ahead": {
    label:
      "A town street with a zebra crossing ahead, just past a pedestrian crossing sign. A woman waits at the far end of the zebra, on your side.",
    layout: { centre: "broken", zebra: { x: 290, width: 30 } },
    props: [
      { name: "shop", x: 100, y: 8, heading: 90 },
      { name: "block-a", x: 380, y: 6, heading: 90 },
      { name: "lamp", x: 230, y: 30, heading: 90 },
      { name: "tree-small", x: 80, y: 160 },
      { name: "man-stand", x: 360, y: 146, heading: 270 },
    ],
    actors: [
      // Eases off from the freeze (its line asks from the moment she steps
      // out, a reaction time before), stops a metre short of the stripes,
      // and goes once she is past the middle of the road.
      you(-100, 50, {
        stops: [
          {
            at: alongYours(280),
            hold: 0,
            until: 6,
            rate: 3,
            after: -0.15,
          },
        ],
        // The line is where it stops: she is never in the way of its nose.
        looks: false,
      }),
      {
        ...walk(
          "woman",
          "woman",
          [
            { x: 305, y: 28 },
            { x: 305, y: 150 },
          ],
          1.4,
          0.6,
        ),
        mark: true,
      },
    ],
    seconds: 8,
    freeze: 0.6,
    outcomes: {
      slow: { change: {} },
      keep: {
        seconds: 5,
        change: {
          you: { stops: undefined, looks: true },
          woman: {
            stops: [
              { at: 22, hold: 1.8 },
              { at: 128, hold: Infinity },
            ],
          },
        },
      },
    },
    teach: {
      watch: "Watch the zebra, and the woman waiting by it",
      moments: [
        { at: 0.3, actor: "woman", text: "Someone at the zebra: ease off" },
        { at: 1.6, actor: "woman", text: "The zebra is hers: give way" },
      ],
      guides: [
        {
          kind: "spot",
          x: 284,
          y: 62,
          text: "Stop here, before the stripes",
          from: 1.6,
          to: 6,
        },
      ],
    },
  },

  /**
   * Road test's tap: past a "Children crossing ahead" sign near a school,
   * at 50 km/h. Children walk home along the pavement across the road; one
   * runs across towards your side. The story slows at the sign.
   */
  "signs-school-ahead": {
    label:
      "A road past a school, just after a children crossing sign. Children walk along the pavement across the road; one of them runs across.",
    layout: { centre: "broken", school: { x: 200 } },
    props: [
      { name: "block-b", x: 120, y: 6, heading: 90 },
      { name: "tree-round", x: 260, y: 12 },
      { name: "fence", x: 330, y: 22, heading: 90 },
      { name: "lamp", x: 200, y: 138, heading: 270 },
      { name: "bush", x: 90, y: 158 },
    ],
    actors: [
      you(-100, 50, {
        then: { t: 0.6, cruise: kmh(25) },
        brakeAt: { t: 2, decel: 4 },
      }),
      walk(
        "friend",
        "child",
        [
          { x: 250, y: 148 },
          { x: 380, y: 148 },
        ],
        1,
        0.3,
      ),
      {
        ...walk(
          "child",
          "child",
          [
            { x: 300, y: 150 },
            { x: 300, y: 24 },
          ],
          2.6,
          0.8,
        ),
        mark: true,
      },
    ],
    seconds: 5,
    hazard: { actor: "child", from: 0.8, to: 2.4 },
    teach: {
      moments: [
        { at: 0.9, actor: "child", text: "She turns to run: the moment" },
        { at: 2.2, actor: "child", text: "Far side or not, she reaches you" },
        { at: 3.6, actor: "you", text: "Slowed at the sign: stopped short" },
      ],
    },
  },

  /**
   * 1.5's worked example (watched, never asked): a zebra in a small town,
   * a man waiting at its edge on your side. You ease off from 50 as soon as
   * you see him, stop with your front short of the stripes, and wait until
   * he has reached the far pavement before you go on. Its own street, so
   * the road test's zebra (`signs-zebra-ahead`) is not one already watched.
   */
  "crossing-stop-before": {
    label:
      "A small-town street with a zebra crossing ahead. A man waits at its edge on your side, about to cross.",
    layout: { centre: "broken", zebra: { x: 270, width: 30 } },
    props: [
      { name: "block-b", x: 80, y: 6, heading: 90 },
      { name: "tree-round", x: 190, y: 12 },
      { name: "block-a", x: 360, y: 6, heading: 90 },
      { name: "lamp", x: 250, y: 138, heading: 270 },
      { name: "bush", x: 110, y: 156 },
      { name: "tree-small", x: 340, y: 160 },
    ],
    actors: [
      you(-60, 40, {
        stops: [{ at: 650, hold: 0, until: 9.6 }],
      }),
      {
        ...walk(
          "man",
          "man",
          [
            { x: 285, y: 30 },
            { x: 285, y: 150 },
          ],
          1.4,
          2.6,
        ),
        mark: true,
      },
    ],
    seconds: 11,
    teach: {
      watch: "Watch the man at the edge of the zebra",
      moments: [
        { at: 1, actor: "man", text: "Facing the road: about to cross" },
        { at: 4.5, actor: "you", text: "Stopped short of the stripes" },
        { at: 9.9, actor: "you", text: "He is across: now you go" },
      ],
    },
  },
} satisfies Record<string, StreetScene>;
