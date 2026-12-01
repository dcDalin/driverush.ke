/**
 * What the 3D scenes load for each thing that stands up: a board car (its
 * id and paint) or one of Kenney's models, how tall it stands in the
 * scenes' units, which way its model faces, the clip a person plays, and
 * how its colours are turned (leaves green, roofs mabati red). Made by
 * `npm run build:lesson-models`: do not edit.
 */
export const MODELS = {
  you: { car: "saloon", paint: "#e89a00", nose: 90 },
  "saloon-white": { car: "saloon", paint: "#f7f7f4", nose: 90 },
  "car-silver": { car: "hatchback", paint: "#c3c8cf", nose: 90 },
  "car-white": { car: "wagon", paint: "#f1f1ec", nose: 90 },
  "car-blue": { car: "crossover", paint: "#23508f", nose: 90 },
  "car-grey": { car: "suv", paint: "#5d626b", nose: 90 },
  "car-red": { car: "saloon", paint: "#a8171d", nose: 90 },
  matatu: { car: "van", paint: "#f4f4f1", nose: 90 },
  lorry: { car: "lorry", paint: "#e9e9e4", nose: 90 },
  pickup: { car: "pickup", paint: "#f1f1ec", nose: 90 },
  "woman-walk": {
    src: "/assets/lesson/models/quaternius/woman.glb?v=b1daf7e5",
    tall: 24,
    nose: -90,
    clip: "walk",
  },
  "woman-stand": {
    src: "/assets/lesson/models/quaternius/woman.glb?v=b1daf7e5",
    tall: 24,
    nose: -90,
    clip: "idle",
  },
  "woman2-walk": {
    src: "/assets/lesson/models/quaternius/woman-dress.glb?v=a434be3c",
    tall: 24,
    nose: -90,
    clip: "walk",
  },
  "woman2-stand": {
    src: "/assets/lesson/models/quaternius/woman-dress.glb?v=a434be3c",
    tall: 24,
    nose: -90,
    clip: "idle",
  },
  "man-walk": {
    src: "/assets/lesson/models/quaternius/man.glb?v=9a102f95",
    tall: 24,
    nose: -90,
    clip: "walk",
  },
  "man-stand": {
    src: "/assets/lesson/models/quaternius/man.glb?v=9a102f95",
    tall: 24,
    nose: -90,
    clip: "idle",
  },
  "child-walk": {
    src: "/assets/lesson/models/quaternius/teen.glb?v=a2a72390",
    tall: 18,
    nose: -90,
    clip: "walk",
  },
  "child-stand": {
    src: "/assets/lesson/models/quaternius/teen.glb?v=a2a72390",
    tall: 18,
    nose: -90,
    clip: "idle",
  },
  "tree-oak": {
    src: "/assets/lesson/models/nature/tree_oak.glb?v=d7fd8773",
    tall: 52,
    nose: -90,
    recolor: { from: 140, to: 200, hue: 96, sat: 0.95, light: 0.78 },
  },
  "tree-round": {
    src: "/assets/lesson/models/nature/tree_detailed.glb?v=c041daf2",
    tall: 46,
    nose: -90,
    recolor: { from: 140, to: 200, hue: 96, sat: 0.95, light: 0.78 },
  },
  "tree-palm": {
    src: "/assets/lesson/models/nature/tree_palmDetailedTall.glb?v=2cbea0f9",
    tall: 60,
    nose: -90,
    recolor: { from: 140, to: 200, hue: 96, sat: 0.95, light: 0.78 },
  },
  "tree-large": {
    src: "/assets/lesson/models/suburban/tree-large.glb?v=16d1f95c",
    tall: 50,
    nose: -90,
    recolor: { from: 140, to: 200, hue: 96, sat: 0.95, light: 0.78 },
  },
  "tree-small": {
    src: "/assets/lesson/models/suburban/tree-small.glb?v=5f63359e",
    tall: 34,
    nose: -90,
    recolor: { from: 140, to: 200, hue: 96, sat: 0.95, light: 0.78 },
  },
  bush: {
    src: "/assets/lesson/models/nature/plant_bushLarge.glb?v=10e1d9fb",
    tall: 12,
    nose: -90,
    recolor: { from: 140, to: 200, hue: 96, sat: 0.95, light: 0.78 },
  },
  planter: {
    src: "/assets/lesson/models/suburban/planter.glb?v=a876e87d",
    tall: 10,
    nose: -90,
  },
  lamp: {
    src: "/assets/lesson/models/roads/light-square.glb?v=6230d136",
    tall: 52,
    nose: -90,
  },
  cone: {
    src: "/assets/lesson/models/roads/construction-cone.glb?v=50ceae45",
    tall: 8,
    nose: -90,
  },
  barrier: {
    src: "/assets/lesson/models/roads/construction-barrier.glb?v=906f73a6",
    tall: 12,
    nose: -90,
  },
  pole: {
    src: "/assets/lesson/models/roads/electricity-pole.glb?v=08c9b924",
    tall: 60,
    nose: -90,
  },
  shop: {
    src: "/assets/lesson/models/commercial/building-e.glb?v=edbe5b49",
    tall: 70,
    nose: -90,
  },
  "block-a": {
    src: "/assets/lesson/models/commercial/building-a.glb?v=5cf220f9",
    tall: 78,
    nose: -90,
  },
  "block-b": {
    src: "/assets/lesson/models/commercial/building-g.glb?v=9a28fa2f",
    tall: 78,
    nose: -90,
  },
  "house-a": {
    src: "/assets/lesson/models/suburban/building-type-a.glb?v=49f32e20",
    tall: 52,
    nose: -90,
    recolor: { from: 140, to: 200, hue: 10, sat: 0.85, light: 0.8 },
  },
  "house-b": {
    src: "/assets/lesson/models/suburban/building-type-f.glb?v=6f778f50",
    tall: 52,
    nose: -90,
    recolor: { from: 140, to: 200, hue: 10, sat: 0.85, light: 0.8 },
  },
  "house-c": {
    src: "/assets/lesson/models/suburban/building-type-k.glb?v=c1b819a5",
    tall: 52,
    nose: -90,
    recolor: { from: 140, to: 200, hue: 10, sat: 0.85, light: 0.8 },
  },
  fence: {
    src: "/assets/lesson/models/suburban/fence-1x3.glb?v=b4f1b79a",
    tall: 9,
    nose: -90,
  },
} as const;

export type ModelName = keyof typeof MODELS;
