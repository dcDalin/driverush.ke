/**
 * What each thing in a theory scene is drawn with. Vehicles are the Model
 * Town Board's own cars in a paint; people and props are models from
 * free packs (`docs/asset-rights.md`), sized to real life here (metres)
 * whatever size their file is.
 *
 * Swapping a model for a better one is a change here (and its file from
 * `npm run build:lesson-world`); nothing else in the scenes names files.
 */
import { MODELS } from "~/components/lesson/scene3d/models.gen";

import { PEOPLE_FILES, PROP_FILES } from "./world-assets.gen";

export const VEHICLES = {
  you: { car: "saloon", paint: "#e89a00" },
  "car-silver": { car: "hatchback", paint: "#c3c8cf" },
  "car-white": { car: "wagon", paint: "#f1f1ec" },
  "car-blue": { car: "crossover", paint: "#23508f" },
  "car-grey": { car: "suv", paint: "#5d626b" },
  "car-red": { car: "saloon", paint: "#a8171d" },
  matatu: { car: "van", paint: "#f4f4f1" },
  lorry: { car: "lorry", paint: "#e9e9e4" },
  pickup: { car: "pickup", paint: "#f1f1ec" },
} as const;
export type VehicleName = keyof typeof VEHICLES;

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

type Recolor = {
  from: number;
  to: number;
  hue: number;
  sat: number;
  light: number;
};

/** A standing thing: its file, how tall it stands (m), and a colour turn. */
export type PropSpec = { src: string; height: number; recolor?: Recolor };

const polyHaven = (name: keyof typeof PROP_FILES): PropSpec => ({
  src: PROP_FILES[name].src,
  height: PROP_FILES[name].height,
});

const kit = (name: keyof typeof MODELS, height: number): PropSpec => {
  const m = MODELS[name] as { src?: string; recolor?: Recolor };
  return { src: m.src!, height, recolor: m.recolor };
};

export const PROPS = {
  "tree-large": kit("tree-large", 8),
  "tree-small": kit("tree-small", 5),
  "tree-round": kit("tree-round", 7),
  "tree-palm": kit("tree-palm", 9),
  "tree-oak": kit("tree-oak", 8),
  bush: polyHaven("shrub"),
  lamp: polyHaven("street-lamp"),
  cone: kit("cone", 0.7),
  fence: kit("fence", 1.1),
} as const;
export type PropName = keyof typeof PROPS;

/** Buildings are built in the page (`dukas.tsx`), not loaded. */
export const BUILDINGS = {
  shop: "duka",
  "block-a": "block",
  "block-b": "block",
  "house-a": "house",
  "house-b": "house",
} as const;
export type BuildingName = keyof typeof BUILDINGS;
