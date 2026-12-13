// Written by `npm run build:lab-signs` (scripts/build-lab-signs.mjs). Do not edit.
/** The chart signs on the labs' roads: each face, its size, its name and voice. */
export const LAB_SIGNS = {
  "bus-stop": {
    src: "/assets/lesson/world/sign-bus-stop.d5b9527acc.webp",
    width: 256,
    height: 142,
    name: "Bus stop",
    audio: "/assets/road-signs/sounds/1.41.mp3?v=2",
  },
  "give-way": {
    src: "/assets/lesson/world/sign-give-way.755206a4b9.webp",
    width: 256,
    height: 223,
    name: "Give way",
    audio: "/assets/road-signs/sounds/R.2.mp3?v=2",
  },
  "route-confirmatory-sign-1-15": {
    src: "/assets/lesson/world/sign-route-confirmatory-sign-1-15.058196b074.webp",
    width: 256,
    height: 123,
    name: "Route confirmatory sign",
    audio: "/assets/road-signs/sounds/1.15.mp3?v=2",
  },
  "speed-limit": {
    src: "/assets/lesson/world/sign-speed-limit.889ee57eb3.webp",
    width: 256,
    height: 256,
    name: "Speed limit",
    audio: "/assets/road-signs/sounds/P.25.mp3?v=2",
  },
  stop: {
    src: "/assets/lesson/world/sign-stop.be4b168c5c.webp",
    width: 256,
    height: 247,
    name: "Stop",
    audio: "/assets/road-signs/sounds/R.1.mp3?v=2",
  },
} as const;

export type LabSignSlug = keyof typeof LAB_SIGNS;
