/**
 * The board's realistic cars, one file each: where its download is and how
 * its parts are sorted (`build`, read by `scripts/build-real-cars.mjs`), how
 * each part is finished (`finish`, `scripts/finish-cars.mjs`), how many
 * spokes its wheels have (`spokes`), and what the wrap's measuring needs
 * told (`wrap`, `scripts/build-car-wrap.mjs`).
 */
import * as crossover from "./crossover.mjs";
import * as hatchback from "./hatchback.mjs";
import * as lorry from "./lorry.mjs";
import * as pickup from "./pickup.mjs";
import * as saloon from "./saloon.mjs";
import * as suv from "./suv.mjs";
import * as van from "./van.mjs";
import * as wagon from "./wagon.mjs";

export const CARS = {
  saloon,
  hatchback,
  wagon,
  pickup,
  suv,
  van,
  lorry,
  crossover,
};
