/**
 * The theory scenes' 3D assets (`npm run build:lesson-world`): files under
 * public/assets/lesson/world, named by their contents. Do not edit.
 */
export const TEXTURES = {
  tar: {
    colour: "/assets/lesson/world/tex-tar.adfdce04b8.webp",
    normal: "/assets/lesson/world/tex-tar-n.74cf12a4e3.webp",
    metres: 3.5,
    credit: "Poly Haven, worn_asphalt (CC0)",
  },
  grass: {
    colour: "/assets/lesson/world/tex-grass.588f21d7c2.webp",
    normal: "/assets/lesson/world/tex-grass-n.002ca073a7.webp",
    metres: 3,
    credit: "Poly Haven, sparse_grass (CC0)",
  },
  earth: {
    colour: "/assets/lesson/world/tex-earth.9861395067.webp",
    normal: "/assets/lesson/world/tex-earth-n.86444cf87f.webp",
    metres: 2.5,
    credit: "Poly Haven, red_laterite_soil_stones (CC0)",
  },
  paving: {
    colour: "/assets/lesson/world/tex-paving.2c6798c414.webp",
    normal: null,
    metres: 2,
    credit: "Poly Haven, concrete_pavement (CC0)",
  },
  plaster: {
    colour: "/assets/lesson/world/tex-plaster.511c9ef7ca.webp",
    normal: "/assets/lesson/world/tex-plaster-n.dceb002e58.webp",
    metres: 2.5,
    credit: "Poly Haven, painted_plaster_wall (CC0)",
  },
  mabati: {
    colour: "/assets/lesson/world/tex-mabati.7b5147ea66.webp",
    normal: "/assets/lesson/world/tex-mabati-n.dfaafa52f4.webp",
    metres: 1.5,
    credit: "Poly Haven, corrugated_iron (CC0)",
  },
  "mabati-rust": {
    colour: "/assets/lesson/world/tex-mabati-rust.e9d97b305e.webp",
    normal: "/assets/lesson/world/tex-mabati-rust-n.f127cf5fb1.webp",
    metres: 1.5,
    credit: "Poly Haven, rusty_corrugated_iron (CC0)",
  },
  shutter: {
    colour: "/assets/lesson/world/tex-shutter.3a9d41c4c3.webp",
    normal: "/assets/lesson/world/tex-shutter-n.9ca03129d6.webp",
    metres: 2.5,
    credit: "Poly Haven, painted_metal_shutter (CC0)",
  },
} as const;

export type TextureName = keyof typeof TEXTURES;

export const PEOPLE_FILES = {
  man: {
    src: "/assets/lesson/world/person-man.67239d44a6.glb",
    height: 1.76,
    clips: ["walk", "idle"],
    credit: "Microsoft Rocketbox, Male_Adult_04 (MIT)",
  },
  "man-2": {
    src: "/assets/lesson/world/person-man-2.a53c2af7d0.glb",
    height: 1.74,
    clips: ["walk", "idle"],
    credit: "Microsoft Rocketbox, Male_Adult_12 (MIT)",
  },
  "man-3": {
    src: "/assets/lesson/world/person-man-3.5d9a4775a9.glb",
    height: 1.72,
    clips: ["walk", "idle"],
    credit: "Microsoft Rocketbox, Male_Adult_18 (MIT)",
  },
  woman: {
    src: "/assets/lesson/world/person-woman.a223e53ccb.glb",
    height: 1.64,
    clips: ["walk", "idle"],
    credit: "Microsoft Rocketbox, Female_Party_02 (MIT)",
  },
  "woman-2": {
    src: "/assets/lesson/world/person-woman-2.560efda09e.glb",
    height: 1.66,
    clips: ["walk", "idle"],
    credit: "Microsoft Rocketbox, Female_Adult_11 (MIT)",
  },
  child: {
    src: "/assets/lesson/world/person-child.a98122d330.glb",
    height: 1.3,
    clips: ["walk", "idle", "run"],
    credit: "Microsoft Rocketbox, Male_Child_02 (MIT)",
  },
} as const;

export const ANIMAL_FILES = {
  goat: {
    src: "/assets/lesson/world/animal-goat.5698dcf205.glb",
    length: 1.3,
    credit: "Microsoft Rocketbox, Goat_Brown_01 (MIT)",
  },
  donkey: {
    src: "/assets/lesson/world/animal-donkey.6b7d7319d3.glb",
    length: 1.9,
    credit: "Microsoft Rocketbox, Donkey_Grey_01 (MIT)",
  },
  chicken: {
    src: "/assets/lesson/world/animal-chicken.1208301f02.glb",
    length: 0.45,
    credit: "Microsoft Rocketbox, Bird_Chicken_Brown_01 (MIT)",
  },
  cow: {
    src: "/assets/lesson/world/animal-cow.932b451a82.glb",
    length: 2.4,
    credit: "Microsoft Rocketbox, Cow_Brown_01 (MIT)",
  },
} as const;

export const PROP_FILES = {
  "street-lamp": {
    src: "/assets/lesson/world/prop-street-lamp.4e54ff6116.glb",
    height: 7,
    credit: "Poly Haven, street_lamp_02 (CC0)",
  },
  shrub: {
    src: "/assets/lesson/world/prop-shrub.a48abe1ed7.glb",
    height: 1.3,
    credit: "Poly Haven, shrub_03 (CC0)",
  },
  football: {
    src: "/assets/lesson/world/prop-football.54f3a727f9.glb",
    height: 0.22,
    credit: "Poly Haven, football (CC0)",
  },
} as const;

export const SKY_FILES = {
  day: {
    src: "/assets/lesson/world/sky-day.fe0d56709d.hdr",
    credit: "Poly Haven, rural_asphalt_road (CC0)",
  },
  dusk: {
    src: "/assets/lesson/world/sky-dusk.39a9c6b391.hdr",
    credit: "Poly Haven, sunset_jhbcentral (CC0)",
  },
  night: {
    src: "/assets/lesson/world/sky-night.d7e5a72a53.hdr",
    credit: "Poly Haven, preller_drive (CC0)",
  },
} as const;

/** Trees and shrubs for every scene, one shared file (`name` is a node). */
export const VEGETATION: {
  src: string;
  trees: Readonly<Record<string, { height: number }>>;
  credit: string;
} | null = {
  src: "/assets/lesson/world/vegetation.8c9f0b2f15.glb",
  trees: {
    "hedge-cypress": {
      height: 2.2,
    },
    pine: {
      height: 13,
    },
    locust: {
      height: 8,
    },
    "fruit-tree": {
      height: 6,
    },
    bush: {
      height: 1.6,
    },
    scrub: {
      height: 1.2,
    },
  },
  credit:
    "Gravel Rally tree pack (27 trees, 3 seasons) by deni_spa (CC BY 4.0), changed",
};

/** Sketchfab picks the owner has downloaded (empty until they are in). */
export const MODEL_FILES: Readonly<
  Record<
    string,
    { src: string; height?: number; length?: number; credit: string }
  >
> = {
  boda: {
    src: "/assets/lesson/world/model-boda.bd6cdc70d6.glb",
    length: 2,
    credit: "Pulsar 135 LS by EmanuelRestrepoVelez (CC BY 4.0), changed",
  },
  zebu: {
    src: "/assets/lesson/world/model-zebu.73723307f6.glb",
    length: 2.3,
    credit: "Zebu Bull by MilySonaManohar (CC BY 4.0), changed",
  },
  acacia: {
    src: "/assets/lesson/world/model-acacia.ce6389549e.glb",
    height: 7,
    credit: "Acacia tree by evolveduk (CC BY 4.0), changed",
  },
  barrier: {
    src: "/assets/lesson/world/model-barrier.caa341873f.glb",
    length: 2,
    credit:
      "concrete road barrier photoscanned by widthRider (CC BY 4.0), changed",
  },
};
