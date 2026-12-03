/**
 * The theory scenes' 3D assets (`npm run build:lesson-world`): files under
 * public/assets/lesson/world, named by their contents. Do not edit.
 */
export const TEXTURES = {
  tar: {
    colour: "/assets/lesson/world/tex-tar.cdfa005c10.webp",
    normal: "/assets/lesson/world/tex-tar-n.ecd87a11c5.webp",
    metres: 3.5,
    credit: "Poly Haven, asphalt_02 (CC0)",
  },
  grass: {
    colour: "/assets/lesson/world/tex-grass.4961c8d71b.webp",
    normal: "/assets/lesson/world/tex-grass-n.d08099d4be.webp",
    metres: 3,
    credit: "Poly Haven, grass_ground (CC0)",
  },
  earth: {
    colour: "/assets/lesson/world/tex-earth.e3df75e696.webp",
    normal: "/assets/lesson/world/tex-earth-n.5962e9cb8e.webp",
    metres: 3,
    credit: "Poly Haven, cracked_red_ground (CC0)",
  },
  paving: {
    colour: "/assets/lesson/world/tex-paving.2c6798c414.webp",
    normal: null,
    metres: 2,
    credit: "Poly Haven, concrete_pavement (CC0)",
  },
} as const;

export type TextureName = keyof typeof TEXTURES;
