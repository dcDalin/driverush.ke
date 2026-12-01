/**
 * The lesson scenes' ground: tiles of real tar, grass and paving (Poly
 * Haven, CC0), tinted to the board's paint (`npm run build:lesson-ground`).
 * Made by that script: do not edit. `units` is how much of a scene one tile
 * covers; `flat` is the plain colour it stands in for.
 */
export const GROUND = {
  tar: {
    src: "/assets/lesson/ground/tar.webp?v=058e0846",
    units: 190,
    flat: "#17181a",
  },
  grass: {
    src: "/assets/lesson/ground/grass.webp?v=94588de2",
    units: 64,
    flat: "#177a2e",
  },
  paving: {
    src: "/assets/lesson/ground/paving.webp?v=e89d9d26",
    units: 44,
    flat: "#aeaba1",
  },
} as const;

export type GroundName = keyof typeof GROUND;
