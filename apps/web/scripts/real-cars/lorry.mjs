/**
 * The lorry: Mitsubishi Fuso Canter by Raed Almaharmah (raedalmaharmah6), CC BY 4.0
 * (https://sketchfab.com/3d-models/mitsubishi-fuso-canter-2b58376d6aaf4641adf30d4c9044de74).
 * A box lorry in metres, all one plain white material, with no glass in its
 * windows: its parts are told apart by where they sit.
 */
import {
  AMBER,
  COVER,
  HEADLAMP,
  PLASTIC,
  REVERSE,
  RUBBER,
  TAIL_RED,
} from "./looks.mjs";

/** Across the lorry, its middle (the model is not centred). */
const MID = 1.145;
const across = (x) => Math.abs(x - MID);
/** The rear lamp clusters: their middle third is the red stop and tail lamp. */
const tailRed = ([x, y, z]) =>
  z > 3.3 && y > 0.6 && y < 0.75 && across(x) > 0.75 && across(x) < 0.93;

export const build = {
  dir: "lorry",
  nose: "+x",
  // Its faces are wound inside out (and its lettering reads backwards, as
  // if it was mirrored once): every triangle is turned round to face out.
  insideOut: true,
  // The board's lorry footprint (`size` in packages/board-core/src/cars.ts):
  // 6 m long, as a short-body Canter, and 2 m across the mirrors. True to
  // the full-length Canter (7.14 m, axles 3.85 m apart) it would not fit the
  // board's turns and line-ups, which are laid out for a 6 m lorry.
  fit: { length: 6, width: 2 },
  rules: [
    // A second copy of the exhaust pipe, on top of the first.
    [/^Object_3\|/, "drop"],
    // Tyres, and the rims with their hubs.
    [/^Object_(5|10)\|/, "wheel"],
    // No glass anywhere: the door mirrors' heads are the only glass.
    [/^Object_4\|/, "glass", ([x, y]) => y > 1.6 && across(x) > 1.03],
    [/^Object_9\|/, "tail", tailRed],
    // The cab, and the box above its floor rail.
    [/^Object_(8|12)\|/, "paint", ([, , z]) => z < -1.6],
    [/^Object_14\|/, "paint", ([, y]) => y > 0.84],
  ],
};

/** Painted steel disc wheels, silver. */
const RIM = { color: [0.72, 0.73, 0.75], metal: 0.35, rough: 0.45 };
/** The frame, axles, tank, mudguards and underrun bar: black. */
const CHASSIS = { color: [0.02, 0.02, 0.022], metal: 0.3, rough: 0.6 };
/** The cab's seats and dash, seen through its open windows. */
const INTERIOR = { color: [0.035, 0.035, 0.04], metal: 0, rough: 0.85 };

// Where the finished lorry's parts sit, in metres (nose at -z).
const front = (z) => z < -3;
const back = (z) => z > 3;
const side = (x) => Math.abs(x);

/**
 * The finish's places were measured on the lorry built 7.14 m long; it is
 * built 6 m long now (`fit`), so each place it is asked about is scaled
 * back to that size first.
 */
const MEASURED_AT = 7.14 / 6;
const measured = (where) => (place) =>
  where({
    ...place,
    x: place.x * MEASURED_AT,
    y: place.y * MEASURED_AT,
    z: place.z * MEASURED_AT,
    r: place.r == null ? place.r : place.r * MEASURED_AT,
  });

const finishAtFullLength = [
  ["wheel", "mat_23", RUBBER, ({ r }) => r > 0.233, "tyre"],
  ["wheel", "mat_23", RIM, null, "rim"],
  // The front: twin round headlamps, amber corner lamps, lamps in the
  // bumper and the grille. It has no number plates to dress.
  [
    "body",
    "mat_23",
    HEADLAMP,
    ({ x, y, z }) =>
      front(z) && y > 0.64 && y < 0.82 && side(x) > 0.45 && side(x) < 0.89,
    "head",
  ],
  [
    "body",
    "mat_23",
    AMBER,
    ({ x, y, z }) => front(z) && y > 0.6 && y < 0.82 && side(x) >= 0.89,
    "corner",
  ],
  [
    "body",
    "mat_23",
    COVER,
    ({ x, y, z }) =>
      front(z) && y > 0.44 && y < 0.58 && side(x) > 0.5 && side(x) < 0.85,
    "fog",
  ],
  [
    "body",
    "mat_23",
    PLASTIC,
    ({ x, y, z }) => front(z) && y > 0.44 && y < 0.95 && side(x) < 0.45,
    "grille",
  ],
  // The rear lamp clusters either side of the red (`tail`): amber outside,
  // white inside.
  [
    "body",
    "mat_23",
    AMBER,
    ({ x, y, z }) => back(z) && y > 0.6 && y < 0.75 && side(x) > 0.89,
    "turn",
  ],
  [
    "body",
    "mat_23",
    REVERSE,
    ({ x, y, z }) =>
      back(z) && y > 0.6 && y < 0.75 && side(x) > 0.6 && side(x) < 0.74,
    "reverse",
  ],
  // Marker lamps: amber along the box's foot, red on its top corners.
  [
    "body",
    "mat_23",
    AMBER,
    ({ x, y }) => side(x) > 1.08 && y > 0.78 && y < 0.95,
    "marker",
  ],
  ["body", "mat_23", TAIL_RED, ({ y, z }) => back(z) && y > 2.8, "top"],
  // The cab's insides, and the windscreen's rubber, wipers and mirror arms.
  [
    "body",
    "mat_23",
    INTERIOR,
    ({ x, y, z }) => z > -3.3 && z < -1.55 && y > 1 && side(x) < 0.98,
    "cabin",
  ],
  ["body", "mat_23", PLASTIC, ({ y, z }) => front(z) && y > 0.95, "trim"],
  ["body", "mat_23", CHASSIS, null, "chassis"],
  ["body", "mat_0.001", CHASSIS],
  ["tail", "mat_23", TAIL_RED],
];

export const finish = finishAtFullLength.map(
  ([part, material, look, where, key]) =>
    where
      ? [part, material, look, measured(where), key]
      : [part, material, look],
);

/** Its steel discs have five slots. */
export const spokes = 5;

/**
 * What the wrap's measuring cannot tell from the shape alone
 * (`scripts/build-car-wrap.mjs`). `cabRear`: where the cab ends and the box
 * begins (metres along, nose at -z). `railTop`: the top of the rail along the
 * box's foot; above it is the flat panel where lettering goes.
 */
export const wrap = { kind: "lorry", cabRear: -1.37, railTop: 0.83 };
