/**
 * The hatchback: 2006 Honda Fit GD3 by kusuma844, CC BY 4.0
 * (https://sketchfab.com/3d-models/2006-honda-fit-gd3-045b9221007747ae87e459710f5287ff).
 * Five plain colours and no cabin: the red is the bodywork, the light grey
 * covers the lamps, the trim, the underside and the hubs alike.
 */

import { ALLOY, HEADLAMP, PLASTIC, RUBBER, TAIL_RED, WELL } from "./looks.mjs";

/** How far a triangle's middle is from the nearer axle, across the wheel. */
const fromAxle = ([, y, z]) =>
  Math.min(Math.hypot(y - 0.453, z + 3.224), Math.hypot(y - 0.453, z - 0.382));

/** Inside a wheel: out past the brake's backing plate, within the tyre. */
const wheel = (p) => Math.abs(p[0]) > 0.8 && fromAxle(p) < 0.46;

/** The floor's faces, in the model's own units. */
const floor = ([x, y, z]) => {
  if (Math.abs(x) >= 1.1) return false;
  if (y < 0.3) return true;
  // Under the front bumper, where the floor steps down.
  if (z < -3.6) return y < 0.33 || (y > 0.6 && y < 0.62);
  if (y < 0.48 || y > 0.73 || z > 1.3) return false;
  return Math.abs(x) < 0.66 || (z > -2.7 && z < -0.15);
};

export const build = {
  dir: "hatchback",
  nose: "-x",
  // Many of its panels face into the car (the maker's file draws both
  // faces of everything): the paint's triangles are turned to face out.
  outward: true,
  rules: [
    [/\|Material\.003$/, "wheel"],
    [/\|Material\.00[14]$/, "wheel", wheel],
    [/\|Material\.002$/, "paint"],
    [/\|Material\.005$/, "glass"],
    // The thick floor under the car, its top and bottom faces: nobody sees
    // them on the board, and the top would fill the wrap template's roof.
    // Its sides stay as the dark sills; the arch liners are left alone.
    [/\|Material\.001$/, "drop", floor],
    [/\|Material\.001$/, "tail", ([, y, z]) => z > 0.9 && y > 1.0],
  ],
};

export const finish = [
  ["wheel", "Material.003", RUBBER],
  ["wheel", "Material.004", ALLOY],
  // The hub and the brake behind the spokes.
  ["wheel", "Material.001", WELL],
  ["tail", "Material.001", TAIL_RED],
  // The grille's slot between the headlamps.
  [
    "body",
    "Material.001",
    PLASTIC,
    ({ x, z }) => z < -1.67 && Math.abs(x) < 0.36,
    "grille",
  ],
  // The headlamps either side of it.
  [
    "body",
    "Material.001",
    HEADLAMP,
    ({ x, y, z }) => z < -1.29 && y > 0.57 && Math.abs(x) > 0.2,
    "head",
  ],
  // The rest of its light grey: the sills, the bumpers' lower parts, the
  // arch liners, the wipers.
  ["body", "Material.001", PLASTIC],
  ["body", "Material.004", PLASTIC],
];

export const spokes = 10;
