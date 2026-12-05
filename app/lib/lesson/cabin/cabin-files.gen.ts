// Written by scripts/build-cockpit.mjs (npm run build:cockpit). Do not edit.

/** The cabin's built files, by quality tier. */
export const CABIN_FILES = {
  "high": "/assets/lesson/cabin/cabin.1a21ceee47.glb",
  "low": "/assets/lesson/cabin/cabin-low.5627ec40fc.glb"
} as const;

/** The yard round the parked car, by quality tier (Poly Haven, CC0). */
export const YARD_FILES = {
  "high": "/assets/lesson/cabin/yard.b14eb27b49.webp",
  "low": "/assets/lesson/cabin/yard-low.715f62cc62.webp"
} as const;

/** The roadside billboard (Jotrain Models, CC BY 4.0). */
export const BILLBOARD_FILE = "/assets/lesson/cabin/billboard.527a69d9d6.glb";
