/**
 * What each thing in a theory scene is drawn with. Vehicles are the Model
 * Town Board's own cars in a paint; people and props are models from
 * free packs (`docs/asset-rights.md`), sized to real life here (metres)
 * whatever size their file is.
 *
 * Swapping a model for a better one is a change here (and its file from
 * `npm run build:lesson-world`); nothing else in the scenes names files.
 */
import { PEOPLE_FILES, PROP_FILES } from "./world-assets.gen";

export const VEHICLES = {
  you: { car: "saloon", paint: "#e89a00" },
  "car-silver": { car: "hatchback", paint: "#c3c8cf" },
  "car-white": { car: "wagon", paint: "#f1f1ec" },
  // no dark paints: a dark car is lost on dark tarmac (owner, 2026-12-21)
  "car-blue": { car: "crossover", paint: "#2f63b0" },
  "car-grey": { car: "suv", paint: "#8e949c" },
  "car-red": { car: "saloon", paint: "#a8171d" },
  matatu: { car: "van", paint: "#f4f4f1" },
  lorry: { car: "lorry", paint: "#e9e9e4" },
  pickup: { car: "pickup", paint: "#f1f1ec" },
} as const;
export type VehicleName = keyof typeof VEHICLES;

/** The looks that are cars, so may be any car model (`car-mix.ts`). */
export const MIXABLE: ReadonlySet<VehicleName> = new Set([
  "you",
  "car-silver",
  "car-white",
  "car-blue",
  "car-grey",
  "car-red",
]);

/** Rocketbox's people (MIT): African Kenyans, with walk, idle (and run) clips. */
const person = (name: keyof typeof PEOPLE_FILES) => ({
  src: PEOPLE_FILES[name].src,
  height: PEOPLE_FILES[name].height,
  clips: { walk: "walk", idle: "idle" },
});

export const PEOPLE = {
  man: person("man"),
  "man-2": person("man-2"),
  "man-3": person("man-3"),
  woman: person("woman"),
  woman2: person("woman-2"),
  child: person("child"),
} as const;
export type PersonName = keyof typeof PEOPLE;

/** A standing thing loaded from a file: the file, and how tall it stands (m). */
export type PropSpec = { src: string; height: number };

const polyHaven = (name: keyof typeof PROP_FILES): PropSpec => ({
  src: PROP_FILES[name].src,
  height: PROP_FILES[name].height,
});

/** Props loaded from a file (Poly Haven, CC0). */
export const PROPS = {
  bush: polyHaven("shrub"),
  lamp: polyHaven("street-lamp"),
} as const;
export type PropName = keyof typeof PROPS;

/**
 * Everything a scene may stand up by name, and how tall (m): trees are the
 * free models' (`models.tsx`), a lamp the Kenyan streetlight and a cone
 * built in the page (`dukas.tsx`), a fence a cypress hedge.
 */
export const STANDING_HEIGHT = {
  "tree-large": 8,
  "tree-small": 5,
  "tree-round": 7,
  "tree-palm": 9,
  "tree-oak": 8,
  bush: 1.4,
  lamp: 8,
  cone: 0.7,
  fence: 2.2,
} as const;
export type ThingName = keyof typeof STANDING_HEIGHT;

/** Buildings are built in the page (`dukas.tsx`), not loaded. */
export const BUILDINGS = {
  shop: "duka",
  "block-a": "block",
  "block-b": "block",
  "house-a": "house",
  "house-b": "house",
} as const;
export type BuildingName = keyof typeof BUILDINGS;
