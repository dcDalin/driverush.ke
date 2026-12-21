/**
 * The pickup: Toyota Hilux 2007 by David_Holiday, CC BY 4.0
 * (https://sketchfab.com/3d-models/toyota-hilux-2007-0234ebed01ee4b87affed0e58673247e).
 * Its parts are named by material only (vpc_v1_006_NN). The cabin, the
 * chassis and the axles are modelled: only the outside is kept.
 */
import { hiddenFaces } from "./back-to-back.mjs";
import {
  ALLOY,
  AMBER,
  CHROME,
  LENS,
  PLASTIC,
  PLATE_REAR,
  REFLECTOR,
  RUBBER,
  STEEL,
  TAIL_RED,
  WELL,
} from "./looks.mjs";

/**
 * Inside a wheel, in the model's own units (nose down -z): the hubs, brakes
 * and centre caps share materials with the lamps and the body's black trim.
 */
const wheel = ([x, y, z]) =>
  Math.abs(x + 43.6) > 20 &&
  Math.min(Math.hypot(y - 9.55, z - 56), Math.hypot(y - 9.55, z - 150.7)) <
    11.3;

export const build = {
  dir: "pickup",
  nose: "+z",
  rules: [
    // Every face is drawn twice, back to back: the copies facing in, and
    // what the bodywork hides, are left out (`back-to-back.mjs`).
    [
      /./,
      "drop",
      hiddenFaces({
        dir: "pickup",
        nose: "+z",
        dropped: /_(04|15)$/,
        // The lamps' clear lenses.
        seeThrough: /_(03|09)$/,
        wheels: (name, mid) =>
          /_(25|27)$/.test(name) || (/_(08|23)$/.test(name) && wheel(mid)),
      }),
    ],
    // The cabin's insides.
    [/_04$/, "drop"],
    // The axles and the chassis under the floor.
    [/_15$/, "drop"],
    // A flat floor under the whole car, between the wheels: nobody sees it,
    // and its top would read as trim over the bonnet in the wrap template.
    [/_05$/, "drop", ([x]) => Math.abs(x + 43.6) < 21],
    // Behind the rims: the hubs and the brake calipers, hidden by the
    // spokes and the brake discs.
    [/_(05|16|22)$/, "drop", wheel],
    [/_(08|23)$/, "wheel", wheel],
    [/_(25|27)$/, "wheel"],
    [/_carpaint_1$/, "paint"],
    [/_13$/, "glass"],
    [/_09$/, "tail"],
  ],
};

export const finish = [
  ["wheel", "vpc_v1_006_27", RUBBER],
  ["wheel", "vpc_v1_006_25", ALLOY],
  ["wheel", "vpc_v1_006_08", CHROME],
  ["wheel", "vpc_v1_006_23", WELL],
  ["tail", "vpc_v1_006_09", TAIL_RED],
  // The black trim: window seals, the grille's mesh, arch liners, mud flaps.
  ["body", "vpc_v1_006_05", PLASTIC],
  // The rear plate's place in the bumper: a blank Kenyan plate.
  [
    "body",
    "vpc_v1_006_07",
    PLATE_REAR,
    ({ x, y, z }) => z > 2 && y < 0.445 && Math.abs(x) < 0.3,
    "plate",
  ],
  ["body", "vpc_v1_006_07", PLASTIC],
  ["body", "vpc_v1_006_16", PLASTIC],
  ["body", "Color_M07", PLASTIC],
  // The housings behind the tail lamps' lenses: red too, so no dark shows
  // through where the thinned lens dips behind them.
  ["body", "vpc_v1_006_10", TAIL_RED, ({ z }) => z > 1.5, "tail"],
  ["body", "vpc_v1_006_10", PLASTIC],
  // The grille, the mirrors, the handles, the badges and the rear bumper.
  ["body", "vpc_v1_006_06", CHROME],
  ["body", "vpc_v1_006_17", CHROME],
  ["body", "vpc_v1_006_18", CHROME],
  // The bowls behind the lamps' clear lenses.
  ["body", "vpc_v1_006_08", REFLECTOR],
  ["body", "vpc_v1_006_19", REFLECTOR],
  // The clear lenses; the one high on the cab's back is the third brake lamp.
  ["body", "vpc_v1_006_03", TAIL_RED, ({ y, z }) => z > 0 && y > 1, "brake"],
  ["body", "vpc_v1_006_03", LENS],
  ["body", "vpc_v1_006_12", AMBER],
  // The side steps.
  ["body", "vpc_v1_006_14", STEEL],
];

export const spokes = 6;
