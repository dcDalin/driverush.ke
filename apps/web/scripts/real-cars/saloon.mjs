/**
 * The saloon: 2014 Toyota Corolla E180 EU (with interior) by Armored Wave,
 * CC BY 4.0
 * (https://sketchfab.com/3d-models/2014-toyota-corolla-e180-eu-with-interior-36f95efb0585464cae43a25a3b3392e8).
 * The same car as before 2026-12-21, now built with far more of its detail
 * kept (owner, 2026-12-21: "Today's Corolla, sharper").
 */
import { ALLOY, CHROME, LENS, REFLECTOR, WELL } from "./looks.mjs";

export const build = {
  dir: "saloon",
  nose: "+z",
  rules: [
    [/^Cube\.00[23]_/, "drop"], // number plates
    [/^corolla_e180_(interior|furniture|dashboard|steering_wheel)/, "drop"],
    [/^corolla_e180_body_(fabric_high|car_plastic_grainy_gray)_/, "drop"],
    [/^corolla_e180_wheels_/, "wheel"],
    [/^corolla_e180_windows_/, "glass"],
    [/^corolla_e180_body_main_paint/, "paint"],
    [/^corolla_e180_body_Material\.005_/, "tail"],
  ],
};

export const finish = [
  // "Klosz" is the lamp's shade: the clear cover over the reflectors.
  ["body", "klosz", LENS],
  // One metal for the lamp bowls, the grille bars and the rims.
  ["body", "main_paint", REFLECTOR],
  ["wheel", "main_paint", ALLOY],
  ["wheel", "Material.013", WELL],
  ["body", "Material.003", CHROME],
  ["body", "miror", CHROME],
  [
    "tail",
    "Material.005",
    { color: [0.45, 0.01, 0.01], metal: 0, rough: 0.15 },
  ],
];

export const spokes = 10;
