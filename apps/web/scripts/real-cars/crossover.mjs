/**
 * The crossover: 2023 Nissan X-Trail 4x4-i by Ddiaz Design (ddiaz-design), CC BY 4.0
 * (https://sketchfab.com/3d-models/2023-nissan-x-trail-4x4-i-f9f2cbdacac74ee7acfe1c731195ccaa).
 * Modelled with its cabin: only the outside is kept. Its units are about a
 * hundredth of a metre.
 */
import {
  CHROME,
  LENS,
  PLASTIC,
  PLATE_FRONT,
  PLATE_REAR,
  REFLECTOR,
  TAIL_RED,
} from "./looks.mjs";

/** Its tyres come with a picture of their sidewall: kept, dark. */
const TYRE = { color: [0.6, 0.6, 0.62], metal: 0, rough: 0.9 };
/** The rims' machined faces: bright, so they read in the board's dim room. */
const MACHINED = { color: [0.9, 0.9, 0.92], metal: 0.55, rough: 0.25 };
/** The dark grey between the rims' machined faces. */
const GUNMETAL = { color: [0.09, 0.09, 0.1], metal: 0.5, rough: 0.4 };
/** Gloss black trim: the grille, pillars, window surrounds, the spoiler. */
const GLOSS_BLACK = { color: [0.008, 0.008, 0.01], metal: 0.2, rough: 0.18 };
/** Every lamp's inside is one picture: lit by itself, so lamps read in shade. */
const LAMPS = {
  color: [1, 1, 1],
  metal: 0.2,
  rough: 0.2,
  emissive: [0.25, 0.25, 0.25],
  glow: true,
};

export const build = {
  dir: "xtrail",
  nose: "+z",
  rules: [
    // The cabin: seats, dash, screens, headliner, door cards, the mirror
    // inside the windscreen. inner1 also carries the door mirrors' glass,
    // out past the body's side.
    [/^xt:inner1_Mesh_9_/, "body", ([x]) => Math.abs(x) > 0.0093],
    [
      /\|(xtinner23|xtinner_leather1|xtinner_sliver1|Interior_Details|Display)$/,
      "drop",
    ],
    [/^xt:houshijing_001_/, "drop"],
    // Tyres, rims, the centre badges and the brake discs.
    [
      /^(xt:)?(lunzi|polySurface1679|polySurface1768|polySurface1269)_/,
      "wheel",
    ],
    [/^(xt:)?pasted__polySurface1932_/, "wheel"],
    [/\|Car_Paint$/, "paint"],
    // The black roof of the two-tone car: a school paints it.
    [/^xt:ding_Mesh_29_/, "paint"],
    // The rear lamps: red lenses over a lit inside, and a clear strip.
    [/^polySurface192[89]_red_glass/, "tail"],
    [/^polySurface192[89]_Glass/, "body"],
    [/\|(Glass|glass_black)$/, "glass"],
  ],
};

export const finish = [
  ["wheel", "xtluntaiB1", TYRE],
  ["wheel", "Chrome", MACHINED],
  ["wheel", "xtblack_ref_lunguB1", GUNMETAL],
  // Plates: blank, white at the front, yellow at the back.
  [
    "body",
    "xtMaterial__2367",
    { ...PLATE_FRONT, plain: true },
    ({ z }) => z < 0,
    "front",
  ],
  ["body", "xtMaterial__2367", { ...PLATE_REAR, plain: true }, null, "rear"],
  // Clear lamp covers: the headlamps' over modelled reflectors, and the
  // strip across the rear lamps.
  ["body", "Glass_01", LENS],
  ["body", "Glass", LENS],
  ["body", "xtmetal_light1", { ...REFLECTOR, glow: true }],
  ["body", "xtXlight1", LAMPS],
  ["body", "Chrome", CHROME],
  ["body", "chrome_SH", CHROME],
  ["body", "Chrome_Light", CHROME],
  ["body", "xtblack_plB4", PLASTIC],
  ["body", "Black_Shine", GLOSS_BLACK],
  ["body", "Black_CP", GLOSS_BLACK],
  ["body", "Black_SH_Map", GLOSS_BLACK],
  ["tail", "red_glass", TAIL_RED],
];

export const spokes = 5;
