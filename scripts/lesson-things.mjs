/**
 * Everything that stands up in the theory scenes, in one list: what each
 * is (a board car in a paint, or one of Kenney's free models), how tall it
 * stands in the scenes' units, and which way its model faces. Read by
 * `build-lesson-iso.mjs` (the 2.5D pictures) and `build-lesson-models.mjs`
 * (the models the 3D scenes load).
 */
export const FRAMES = 16;

export const KITS = {
  people: "mini-characters/src/Models/GLB format",
  nature: "nature-kit/src/Models/GLTF format",
  commercial: "city-kit-commercial/src/Models/GLB format",
  suburban: "city-kit-suburban/src/Models/GLB format",
  roads: "city-kit-roads/src/Models/GLB format",
  // Quaternius' realistic people, slimmed by `build-lesson-people.mjs`.
  quaternius: "quaternius-people/built",
};

const car = (name, model, paint) => ({
  name,
  car: model,
  src: `/assets/board/cars/${model}.glb`,
  paint: `#${paint}`,
  nose: 90,
  frames: FRAMES,
});

/** Kenney's models face +z: towards you at heading 90. */
const kit = (name, kitName, file, tall, more = {}) => ({
  name,
  src: `/_lesson-src/${kitName}/${encodeURIComponent(file)}`,
  stage: { kit: kitName, file },
  tall,
  nose: -90,
  frames: 1,
  ...more,
});

const walking = { clip: "walk", at: 0.3, frames: FRAMES };
const standing = { clip: "idle", at: 0.2, frames: FRAMES };

export const LEAVES = { from: 140, to: 200, hue: 96, sat: 0.95, light: 0.78 };
export const MABATI = { from: 140, to: 200, hue: 10, sat: 0.85, light: 0.8 };

export const THINGS = [
  // The board's vehicles, in the paints the scenes use.
  car("you", "saloon", "e89a00"),
  car("saloon-white", "saloon", "f7f7f4"),
  car("car-silver", "hatchback", "c3c8cf"),
  car("car-white", "wagon", "f1f1ec"),
  car("car-blue", "crossover", "23508f"),
  car("car-grey", "suv", "5d626b"),
  car("car-red", "saloon", "a8171d"),
  car("matatu", "van", "f4f4f1"),
  car("lorry", "lorry", "e9e9e4"),
  car("pickup", "pickup", "f1f1ec"),
  // People (Quaternius, CC0), a little larger than life in the pictures so
  // they read on a phone; the 3D scenes stand them at a real height.
  kit("woman-walk", "quaternius", "woman.glb", 24, walking),
  kit("woman-stand", "quaternius", "woman.glb", 24, standing),
  kit("woman2-walk", "quaternius", "woman-dress.glb", 24, walking),
  kit("woman2-stand", "quaternius", "woman-dress.glb", 24, standing),
  kit("man-walk", "quaternius", "man.glb", 24, walking),
  kit("man-stand", "quaternius", "man.glb", 24, standing),
  kit("child-walk", "quaternius", "teen.glb", 18, walking),
  kit("child-stand", "quaternius", "teen.glb", 18, standing),
  // Trees and the verge.
  kit("tree-oak", "nature", "tree_oak.glb", 52, { recolor: LEAVES }),
  kit("tree-round", "nature", "tree_detailed.glb", 46, { recolor: LEAVES }),
  kit("tree-palm", "nature", "tree_palmDetailedTall.glb", 60, {
    recolor: LEAVES,
  }),
  kit("tree-large", "suburban", "tree-large.glb", 50, { recolor: LEAVES }),
  kit("tree-small", "suburban", "tree-small.glb", 34, { recolor: LEAVES }),
  kit("bush", "nature", "plant_bushLarge.glb", 12, { recolor: LEAVES }),
  kit("planter", "suburban", "planter.glb", 10),
  // Street things.
  kit("lamp", "roads", "light-square.glb", 52, { frames: FRAMES }),
  kit("cone", "roads", "construction-cone.glb", 8),
  kit("barrier", "roads", "construction-barrier.glb", 12, { frames: FRAMES }),
  kit("pole", "roads", "electricity-pole.glb", 60),
  // Buildings: each turns, so its front can face the road.
  kit("shop", "commercial", "building-e.glb", 70, { frames: FRAMES }),
  kit("block-a", "commercial", "building-a.glb", 78, { frames: FRAMES }),
  kit("block-b", "commercial", "building-g.glb", 78, { frames: FRAMES }),
  kit("house-a", "suburban", "building-type-a.glb", 52, {
    frames: FRAMES,
    recolor: MABATI,
  }),
  kit("house-b", "suburban", "building-type-f.glb", 52, {
    frames: FRAMES,
    recolor: MABATI,
  }),
  kit("house-c", "suburban", "building-type-k.glb", 52, {
    frames: FRAMES,
    recolor: MABATI,
  }),
  kit("fence", "suburban", "fence-1x3.glb", 9, { frames: FRAMES }),
];
