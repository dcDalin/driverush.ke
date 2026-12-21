/**
 * The suv: Toyota Land Cruiser J200 2017 by David_Holiday, CC BY 4.0
 * (https://sketchfab.com/3d-models/toyota-land-cruiser-j200-2017-374e85a6e18743429f6d9c0e7bbffb3c).
 */
import { hiddenFaces } from "./back-to-back.mjs";
import {
  ALLOY,
  AMBER,
  CHROME,
  LENS,
  PLASTIC,
  PLATE_FRONT,
  PLATE_REAR,
  REFLECTOR,
  RUBBER,
  STEEL,
  TAIL_RED,
  WELL,
} from "./looks.mjs";

/** Inside a wheel: a tyre and its rim, either axle. */
const wheel = ([x, y, z]) =>
  Math.abs(x - 217.2) > 120 &&
  Math.min(Math.hypot(y - 76.7, z - 180.4), Math.hypot(y - 76.7, z - 725.2)) <
    80;

/**
 * The cabin, inside the glass and the doors: seats, the dashboard, the
 * linings, the boot. Low down it stays narrower, clear of the wheel arches.
 */
const cabin = ([x, y, z]) =>
  Math.abs(x - 217.2) < (y > 190 ? 140 : 130) &&
  y > 106 &&
  y < 300 &&
  z > (y > 190 ? 330 : 285) &&
  z < 895;

/** Under the bonnet and the floor, between the wheels: the engine, the chassis. */
const under = ([x, y, z]) =>
  Math.abs(x - 217.2) < 118 && y < 200 && z > 85 && z < 870;

/**
 * Just under the bonnet, clear of the headlamps: an inner skin that thins
 * into sheets across the engine bay.
 */
const underBonnet = ([x, y, z]) =>
  Math.abs(x - 217.2) < (z < 120 ? 118 : 165) &&
  y > 140 &&
  y < 236 &&
  z > 25 &&
  z < 225;

/** The sunroof's panel slid back under the roof, behind its opening. */
const sunroofPanel = ([x, y, z]) =>
  Math.abs(x - 217.2) < 118 && y > 330 && z > 517 && z < 758;

/**
 * The glass: the outer face of each pane is named tinted_window, and so is
 * the inner face of nearly everything else, below the windows.
 */
const ABOVE_THE_DOORS = 228;

export const build = {
  dir: "suv",
  nose: "+z",
  rules: [
    // Every face is drawn twice, back to back, the copy facing in given the
    // window's material (\`back-to-back.mjs\`).
    [
      /./,
      "drop",
      hiddenFaces({
        dir: "suv",
        nose: "+z",
        dropped: /\|(material|material_0|windows)$/,
        // The lamps' lenses, clear or red.
        seeThrough: /\|Material__(1440|1460|1498|1567)$/,
        wheels: (name, mid) => wheel(mid),
        // The board draws glass from both sides: one pane each.
        once: (name, [, y]) =>
          /\|tinted_window$/.test(name) && y > ABOVE_THE_DOORS,
        // The bodywork has a second skin a few millimetres inside it.
        near: 0.0003,
        least: 20,
      }),
    ],
    // Four triangles far off to one side, flat on the ground: a stray.
    [/\|material_0$/, "drop"],
    // The number plates' printed numbers.
    [/\|material$/, "drop"],
    // A second copy of the glass, just inside the first.
    [/\|windows$/, "drop"],
    // The insides, seen through the windows.
    [
      /\|(Material__1388|Material__1389|Material__1415|Material__1572|body)$/,
      "drop",
      cabin,
    ],
    [
      /\|tinted_window$/,
      "drop",
      (mid) => cabin(mid) && mid[1] < ABOVE_THE_DOORS,
    ],
    [/./, "wheel", wheel],
    // Nobody sees them, and their tops would read as trim over the bonnet in
    // the wrap template.
    [/\|(Material__1388|Material__1389|tinted_window)$/, "drop", under],
    [/\|(Material__1388|tinted_window)$/, "drop", underBonnet],
    [/\|tinted_window$/, "drop", sunroofPanel],
    [/\|body$/, "paint"],
    [/\|Material__1567$/, "tail"],
    [/\|tinted_window$/, "glass", ([, y]) => y > ABOVE_THE_DOORS],
  ],
};

/** A rim ends here; the tyre is from here out (metres from the axle). */
const RIM = 0.243;

export const finish = [
  // The wheels on one side are mirrored copies whose outer faces carry the
  // window's material, so all four are told by where they sit instead: the
  // tyre, the spokes' faces out at the rim's front, the dark well behind.
  ...[
    "Material__1388",
    "Material__1389",
    "Material__1390",
    "tinted_window",
  ].flatMap((name) => [
    ["wheel", name, RUBBER, ({ r }) => r > RIM, "tyre"],
    ["wheel", name, ALLOY, ({ x }) => Math.abs(x) > 0.735, "spokes"],
    ["wheel", name, WELL],
  ]),
  ["tail", "Material__1567", TAIL_RED],
  // The black trim: pillars, arch liners, door shuts, roof rails, mud flaps.
  ["body", "Material__1388", PLASTIC],
  // The inner faces of the bodywork, where a few show at its edges.
  ["body", "tinted_window", PLASTIC],
  ["body", "Material__1434", PLASTIC],
  ["body", "Material__1438", PLASTIC],
  ["body", "Material__1405", PLASTIC],
  ["body", "Material__1415", PLASTIC],
  // The window line, the door strips, the grille, the badges.
  ["body", "Material__1389", CHROME],
  ["body", "Material__1428", CHROME],
  ["body", "Material__1436", CHROME],
  ["body", "Material__1437", CHROME],
  ["body", "Material__1458", CHROME],
  ["body", "Color_001", CHROME],
  // The grille's bars; at the back, the bumper's step plate.
  ["body", "Material__1402", CHROME, ({ z }) => z < 0, "front"],
  ["body", "Material__1402", STEEL],
  ["body", "Material__1404", STEEL],
  // The plates' places: blank Kenyan plates, white in front, yellow behind.
  ["body", "Material__1435", PLATE_FRONT, ({ z }) => z < 0, "front"],
  ["body", "Material__1435", PLATE_REAR],
  // The lamps: clear lenses over bright bowls, amber indicators, red at the back.
  ["body", "Material__1498", LENS],
  ["body", "Material__1440", LENS],
  ["body", "Material__1398", REFLECTOR],
  ["body", "Material__1393", REFLECTOR],
  ["body", "Material__1399", REFLECTOR],
  ["body", "Material__1408", REFLECTOR],
  ["body", "Material__1411", REFLECTOR],
  ["body", "Material__1412", AMBER],
  ["body", "Material__1410", TAIL_RED],
  ["body", "Material__1409", TAIL_RED],
  ["body", "Material__1400", TAIL_RED],
  ["body", "Material__1460", TAIL_RED],
];

export const spokes = 6;
