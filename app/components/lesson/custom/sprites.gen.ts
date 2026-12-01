/**
 * The lesson scenes' vehicles: the board's own models photographed from
 * straight above (`npm run build:lesson-sprites`). Made by that script: do
 * not edit. Sizes are in the scenes' own units; `w` and `h` are the whole
 * picture, with the margin its shadow falls in.
 */
export const SPRITES = {
  you: {
    src: "/assets/lesson/vehicles/you.webp?v=060e3dc9",
    length: 34,
    breadth: 16.4,
    w: 44,
    h: 26.4,
  },
  "saloon-white": {
    src: "/assets/lesson/vehicles/saloon-white.webp?v=51e3785c",
    length: 34,
    breadth: 16.4,
    w: 44,
    h: 26.4,
  },
  "car-silver": {
    src: "/assets/lesson/vehicles/car-silver.webp?v=1b686664",
    length: 34.4,
    breadth: 16.6,
    w: 44.4,
    h: 26.6,
  },
  "car-white": {
    src: "/assets/lesson/vehicles/car-white.webp?v=f4a9b1f1",
    length: 35.6,
    breadth: 16.6,
    w: 45.6,
    h: 26.6,
  },
  "car-blue": {
    src: "/assets/lesson/vehicles/car-blue.webp?v=25285f09",
    length: 35.3,
    breadth: 16.6,
    w: 45.2,
    h: 26.6,
  },
  "car-grey": {
    src: "/assets/lesson/vehicles/car-grey.webp?v=988a9f13",
    length: 36.7,
    breadth: 16.6,
    w: 46.8,
    h: 26.6,
  },
  "car-red": {
    src: "/assets/lesson/vehicles/car-red.webp?v=e866b240",
    length: 34,
    breadth: 16.4,
    w: 44,
    h: 26.4,
  },
  matatu: {
    src: "/assets/lesson/vehicles/matatu.webp?v=130c523a",
    length: 42.7,
    breadth: 21.3,
    w: 52.6,
    h: 31.2,
  },
  lorry: {
    src: "/assets/lesson/vehicles/lorry.webp?v=fc358278",
    length: 57.5,
    breadth: 18.1,
    w: 67.4,
    h: 28,
  },
  pickup: {
    src: "/assets/lesson/vehicles/pickup.webp?v=baf1d2ef",
    length: 37.4,
    breadth: 14.3,
    w: 47.4,
    h: 24.2,
  },
} as const;

export type SpriteName = keyof typeof SPRITES;
