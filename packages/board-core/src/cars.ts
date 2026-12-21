import { CAR } from "./car";

/** A vehicle's size on the board, in metres. */
export type CarSize = {
  length: number;
  width: number;
  /** Front axle to rear axle: a longer one turns in a wider circle. */
  wheelbase: number;
  /** To the roof, without a school's name board. */
  height: number;
};

/** The size the six cars share: they differ in looks only. */
const CAR_SIZE: CarSize = {
  length: CAR.length,
  width: CAR.width,
  wheelbase: CAR.wheelbase,
  height: 1.5,
};

/**
 * The vehicles the learner can drive on the board. The six cars differ in
 * looks only: each is scaled to the same footprint. A bigger vehicle is true
 * to its own size (`size`), and the board's physics, line-ups and camera go
 * by that (owner, 2026-11-22).
 *
 * `big`: too long for an angle parking bay, which is for small cars. Such a
 * vehicle is never parked in one, and its driver is handed a car for an
 * angle parking task.
 *
 * The models are free ones made by others and cut down by
 * `scripts/build-real-cars.mjs` (who made each: docs/asset-rights.md), then
 * given their wrap templates by `scripts/build-car-wrap.mjs`. They look like
 * the cars Kenyans learn in and drive, but carry generic names here.
 */
/** The car menu pictures' version: bump it when they are taken again. */
const THUMB_V = 7;

export const BOARD_CARS = [
  // `model`: who made it, and its page. A CC BY model must be credited where
  // the cars are chosen (board-settings-sheet); the others are credited too.
  // The `?v=` (the van, lorry and crossover started later, so theirs is
  // lower): bump a model's whenever `scripts/finish-cars.mjs` or the builder
  // changes its file.
  // A new address, so no cache hands out an old one. Keep public/sw.js's
  // BOARD_FILES in step.
  // `lite`: the same car thinned for phones (`scripts/build-car-lite.mjs`),
  // drawn on the low tier (`liteModel`); its own `?v=`, kept in step too.
  // `thumb`: its small picture for the car menu, taken off the model by
  // `npm run build:car-thumbs` (in each school's paint too: `carThumb`).
  // Take them again when a model or a school's paint changes, and bump
  // THUMB_V here and the `?v=` in sw.js.
  {
    id: "saloon",
    label: "Saloon",
    src: "/assets/board/cars/saloon.glb?v=9",
    lite: "/assets/board/cars/saloon-lite.glb?v=1",
    thumb: `/assets/board/cars/thumbs/saloon.webp?v=${THUMB_V}`,
    size: CAR_SIZE,
    model: {
      by: "Armored Wave",
      page: "https://sketchfab.com/3d-models/2014-toyota-corolla-e180-eu-with-interior-36f95efb0585464cae43a25a3b3392e8",
      ccBy: true,
    },
  },
  {
    id: "hatchback",
    label: "Hatchback",
    src: "/assets/board/cars/hatchback.glb?v=10",
    lite: "/assets/board/cars/hatchback-lite.glb?v=1",
    thumb: `/assets/board/cars/thumbs/hatchback.webp?v=${THUMB_V}`,
    size: CAR_SIZE,
    model: {
      by: "kusuma844",
      page: "https://sketchfab.com/3d-models/2006-honda-fit-gd3-045b9221007747ae87e459710f5287ff",
      ccBy: true,
    },
  },
  {
    id: "wagon",
    label: "Wagon",
    src: "/assets/board/cars/wagon.glb?v=8",
    lite: "/assets/board/cars/wagon-lite.glb?v=1",
    thumb: `/assets/board/cars/thumbs/wagon.webp?v=${THUMB_V}`,
    size: CAR_SIZE,
    model: {
      by: "tnikita",
      page: "https://sketchfab.com/3d-models/toyota-probox-1b48dd220c69495e8f278376fb7a3add",
      ccBy: true,
    },
  },
  {
    id: "pickup",
    label: "Pickup",
    src: "/assets/board/cars/pickup.glb?v=9",
    lite: "/assets/board/cars/pickup-lite.glb?v=1",
    thumb: `/assets/board/cars/thumbs/pickup.webp?v=${THUMB_V}`,
    size: CAR_SIZE,
    model: {
      by: "David_Holiday",
      page: "https://sketchfab.com/3d-models/toyota-hilux-2007-0234ebed01ee4b87affed0e58673247e",
      ccBy: true,
    },
  },
  {
    id: "suv",
    label: "SUV",
    src: "/assets/board/cars/suv.glb?v=10",
    lite: "/assets/board/cars/suv-lite.glb?v=1",
    thumb: `/assets/board/cars/thumbs/suv.webp?v=${THUMB_V}`,
    size: CAR_SIZE,
    model: {
      by: "David_Holiday",
      page: "https://sketchfab.com/3d-models/toyota-land-cruiser-j200-2017-374e85a6e18743429f6d9c0e7bbffb3c",
      ccBy: true,
    },
  },
  // The two below are true to size (owner, 2026-11-22), measured off the
  // built models: scripts/build-real-cars.mjs `fit`.
  {
    id: "van",
    label: "Van",
    src: "/assets/board/cars/van.glb?v=4",
    lite: "/assets/board/cars/van-lite.glb?v=1",
    thumb: `/assets/board/cars/thumbs/van.webp?v=${THUMB_V}`,
    size: { length: 4.74, width: 1.85, wheelbase: 2.55, height: 1.92 },
    big: true,
    model: {
      by: "Alvin.Woodly",
      page: "https://sketchfab.com/3d-models/low-poly-2013-toyota-hiace-f83b4ed4d8534efb81def77b6c1b642d",
      ccBy: true,
    },
  },
  {
    id: "lorry",
    label: "Lorry",
    src: "/assets/board/cars/lorry.glb?v=5",
    lite: "/assets/board/cars/lorry-lite.glb?v=1",
    thumb: `/assets/board/cars/thumbs/lorry.webp?v=${THUMB_V}`,
    // Its axles are 3.2 m apart, but it steers by a car's wheelbase: a
    // cab-over lorry's front wheels turn further than a car's, and the turn
    // through a gap in the central reserve is laid out for a car's circle.
    // With 3.2 it clipped the reserve there (board.test.ts drives it).
    size: { length: 6, width: 1.99, wheelbase: 2.6, height: 2.62 },
    big: true,
    model: {
      by: "Raed Almaharmah",
      page: "https://sketchfab.com/3d-models/mitsubishi-fuso-canter-2b58376d6aaf4641adf30d4c9044de74",
      ccBy: true,
    },
  },
  // A car, at the cars' shared size.
  {
    id: "crossover",
    label: "Crossover",
    src: "/assets/board/cars/crossover.glb?v=5",
    lite: "/assets/board/cars/crossover-lite.glb?v=1",
    thumb: `/assets/board/cars/thumbs/crossover.webp?v=${THUMB_V}`,
    size: CAR_SIZE,
    model: {
      by: "Ddiaz Design",
      page: "https://sketchfab.com/3d-models/2023-nissan-x-trail-4x4-i-f9f2cbdacac74ee7acfe1c731195ccaa",
      ccBy: true,
    },
  },
] as const;

/**
 * The light copy of a vehicle's model (`BOARD_CARS[].lite`) for an address
 * of its full one; any other address as it is. Phones draw the light copy:
 * the full car is up to about 50,000 triangles, the light one at most about
 * the 20,000 every car had before (the pickup about 38,000)
 * (owner, 2026-12-21: decent-looking cars that stay light).
 */
export function liteModel(src: string): string {
  return BOARD_CARS.find((car) => car.src === src)?.lite ?? src;
}

/**
 * A vehicle's menu picture in a driving school's paint and roof board, as it
 * is driven while that school is on the board (from its livery, in
 * Supabase Storage); the plain one with no school or no picture.
 */
export function carThumb(
  car: BoardCarId,
  school: { thumbs: Partial<Record<BoardCarId, string>> } | null,
): string {
  return (
    school?.thumbs[car] ?? `/assets/board/cars/thumbs/${car}.webp?v=${THUMB_V}`
  );
}

/** The size every `thumb` is saved at: scripts/build-car-thumbs.mjs. */
export const CAR_THUMB_SIZE = { width: 320, height: 171 } as const;

/** The licence most of the models are shared under, which asks for a credit. */
export const CC_BY = "https://creativecommons.org/licenses/by/4.0/";

export type BoardCarId = (typeof BOARD_CARS)[number]["id"];
/** What the learner asked for. "random" is a different car each visit. */
export type BoardCarSetting = BoardCarId | "random";

const IDS: readonly BoardCarId[] = BOARD_CARS.map((car) => car.id);

type Entry = { id: BoardCarId; size: CarSize; big?: boolean };
const ENTRIES: readonly Entry[] = BOARD_CARS;

/** How big a vehicle is. An id that is not on the list is a car's size. */
export function sizeOf(id: BoardCarId | undefined): CarSize {
  return ENTRIES.find((car) => car.id === id)?.size ?? CAR_SIZE;
}

/** Too long for an angle parking bay. */
export function isBig(id: BoardCarId | undefined): boolean {
  return ENTRIES.find((car) => car.id === id)?.big === true;
}

/** The vehicles that fit an angle parking bay: the cars. */
export const SMALL_CARS: readonly BoardCarId[] = ENTRIES.filter(
  (car) => !car.big,
).map((car) => car.id);

/**
 * The car for this visit. `roll` is a number from 0 up to (not including) 1,
 * drawn once per visit, so the car does not change between tasks.
 */
export function resolveCar(
  setting: BoardCarSetting | undefined,
  roll: number,
  /**
   * The cars a learner who has not chosen may be given: the ones the visit's
   * sponsoring school has paint for. Left out, any car.
   */
  allowed?: readonly BoardCarId[],
): BoardCarId {
  if (setting && setting !== "random" && IDS.includes(setting)) return setting;
  const pool = allowed?.filter((id) => IDS.includes(id)).length
    ? allowed.filter((id) => IDS.includes(id))
    : IDS;
  const at = Math.min(
    pool.length - 1,
    Math.max(0, Math.floor(roll * pool.length)),
  );
  return pool[at]!;
}

const BIG_CARS: readonly BoardCarId[] = ENTRIES.filter((car) => car.big).map(
  (car) => car.id,
);

/**
 * Which model stands parked in the `i`th taken bay. An angle bay takes a
 * small car; a flush box, the long vehicles where there are any.
 */
export function parkedModel(i: number, flush = false): BoardCarId {
  const pool = flush && BIG_CARS.length ? BIG_CARS : SMALL_CARS;
  return pool[i % pool.length]!;
}

/** The cars the learner is not driving, for the others on the board. */
export function carsBeside(driven: BoardCarId): BoardCarId[] {
  return IDS.filter((id) => id !== driven);
}

/**
 * Which model the `i`th other car on the table is: its own where the task
 * says, or else the next of the ones the learner is not driving. The scene
 * and the physics both ask here, so a car is as big as it looks.
 */
export function modelBeside(
  driven: BoardCarId,
  own: BoardCarId | undefined,
  i: number,
): BoardCarId {
  if (own) return own;
  // A big vehicle is on the table only where the task names it: the spaces
  // the unnamed cars stand in (bays, blocked roads) are a car's size.
  const beside = SMALL_CARS.filter((id) => id !== driven);
  return beside[i % beside.length]!;
}
