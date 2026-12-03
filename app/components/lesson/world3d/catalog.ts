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

export const PEOPLE = {
  man: {
    src: MODELS["man-walk"].src,
    height: 1.74,
    clips: { walk: "walk", idle: "idle" },
  },
  woman: {
    src: MODELS["woman-walk"].src,
    height: 1.64,
    clips: { walk: "walk", idle: "idle" },
  },
  woman2: {
    src: MODELS["woman2-walk"].src,
    height: 1.66,
    clips: { walk: "walk", idle: "idle" },
  },
  child: {
    src: MODELS["child-walk"].src,
    height: 1.22,
    clips: { walk: "walk", idle: "idle" },
  },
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
  bush: kit("bush", 1.4),
  lamp: kit("lamp", 6.5),
  shop: kit("shop", 6),
  "house-a": kit("house-a", 5.5),
  "house-b": kit("house-b", 5.5),
  "block-a": kit("block-a", 10),
  "block-b": kit("block-b", 10),
  cone: kit("cone", 0.7),
  fence: kit("fence", 1.1),
} as const;
export type PropName = keyof typeof PROPS;
