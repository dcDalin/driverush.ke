/**
 * The wagon: Toyota Probox by tnikita ("Ford mondeo"), CC BY 4.0
 * (https://sketchfab.com/3d-models/toyota-probox-1b48dd220c69495e8f278376fb7a3add).
 * A SketchUp model with its engine and cabin modelled: only the outside is
 * kept.
 */
import {
  AMBER,
  CHROME,
  COVER,
  PLASTIC,
  REVERSE,
  RUBBER,
  STEEL,
  TAIL_RED,
} from "./looks.mjs";

/**
 * Its tyres and rims share materials with its bodywork and lamps. Cast wide:
 * it must catch the whole tyre, tread and all. What it catches beyond the
 * tyre, `trueWheels` hands back to the body.
 */
const wheel = ([x, y, z]) =>
  Math.abs(x + 0.945) > 0.55 &&
  y < 0.72 &&
  (Math.hypot(y - 0.31, z - 0.72) < 0.39 ||
    Math.hypot(y - 0.31, z - 3.29) < 0.39);

export const build = {
  dir: "wagon",
  nose: "+z",
  rules: [
    [/\|(material_4|light1|wheel1)$/, "wheel", wheel],
    // Its light-grey skin is the paint; the dark grey is the panels'
    // inward-facing backs, the tyres and the plastic trim.
    [/\|body1$/, "paint"],
    [/\|Translucent_Glass_Gray$/, "glass"],
    [/\|tail1$/, "tail"],
    [/\|(light1|Turn_Signal_Reflector|Color_C01|material_4|window1)$/, "body"],
    [/./, "drop"],
  ],
};

export const finish = [
  ["wheel", "material_4", RUBBER],
  ["wheel", "light1", STEEL],
  ["wheel", "wheel1", STEEL],
  ["body", "material_4", PLASTIC],
  // One pale grey for the lamps, the badges, the plates and a panel around
  // the front plate.
  [
    "body",
    "light1",
    COVER,
    ({ x, z }) => z < -1.7 && Math.abs(x) > 0.4,
    "head",
  ],
  [
    "body",
    "light1",
    REVERSE,
    ({ x, z }) => z > 1.8 && Math.abs(x) > 0.6,
    "reverse",
  ],
  [
    "body",
    "light1",
    CHROME,
    ({ x, y, z }) => Math.abs(x) < 0.07 && y > (z < 0 ? 0.6 : 0.85),
    "badge",
  ],
  [
    "body",
    "light1",
    PLASTIC,
    ({ x, y, z, wide }) =>
      z < -1.9 && y < 0.6 && (wide > 0.31 || Math.abs(x) > 0.16),
    "panel",
  ],
  ["tail", "tail1", TAIL_RED],
  ["body", "Color_C01", AMBER],
];

export const spokes = 14;
