/**
 * The van: Low Poly 2013 Toyota HiAce by Alvin.Woodly, CC BY 4.0
 * (https://sketchfab.com/3d-models/low-poly-2013-toyota-hiace-f83b4ed4d8534efb81def77b6c1b642d).
 * True to size: a van is longer and narrower than the cars (owner,
 * 2026-11-22). Kept as it was when the other cars were rebuilt (owner,
 * 2026-12-21): no cleaner, more detailed van was found.
 */
import {
  AMBER,
  COVER,
  HEADLAMP,
  PLASTIC,
  REVERSE,
  RUBBER,
  STEEL,
  TAIL_RED,
  WELL,
} from "./looks.mjs";

export const build = {
  dir: "van",
  nose: "+z",
  // The model's own size: 4.74 m long, 1.84 m across the body (2.29 m
  // across the mirrors, which is what `width` has to let through).
  fit: { length: 4.74, width: 2.29 },
  // A low-poly model: it was built under the old, smaller limits.
  triangles: 20000,
  textureSize: 512,
  rules: [
    [/^(front|rear) (left|right) wheel/, "wheel"],
    [/\|base$/, "paint"],
    [/\|(window|glass|glass_with_squares)$/, "glass"],
    [/\|(brake_lights|tail_light_glass)$/, "tail"],
  ],
};

export const finish = [
  ["wheel", "rubber", RUBBER],
  ["wheel", "wheel", WELL],
  ["wheel", "hubcaps", STEEL],
  ["body", "headlight", HEADLAMP],
  ["body", "indicator_light", AMBER],
  ["body", "reverse_lights", REVERSE],
  ["tail", "brake_lights", TAIL_RED],
  ["body", "secondary", PLASTIC],
  // The headlamp covers came as window glass, which the board tints dark.
  [
    "glass",
    "glass",
    { ...COVER, to: "lamps" },
    ({ y, z }) => y < 1.1 && z < -1.9,
  ],
];

export const spokes = 6;

/** What the wrap's measuring cannot tell from the shape alone. */
export const wrap = { kind: "van" };
