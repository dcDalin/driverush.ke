/**
 * The looks the finishing pass (`scripts/finish-cars.mjs`) gives a car's
 * parts, shared by every car's own file in this folder.
 */

// Colours are linear, as glTF keeps them.

/** Tyre rubber: nearly black, dull. */
export const RUBBER = { color: [0.012, 0.012, 0.013], metal: 0, rough: 0.92 };
/** An alloy rim: bright, a little soft so the room's lights do not sparkle. */
export const ALLOY = { color: [0.78, 0.79, 0.8], metal: 1, rough: 0.28 };
/** A painted steel rim or a plastic wheel cover. */
export const STEEL = { color: [0.55, 0.56, 0.57], metal: 0.85, rough: 0.42 };
/** The dark well behind the spokes: brakes, the barrel's shadow. */
export const WELL = { color: [0.02, 0.02, 0.022], metal: 0.3, rough: 0.8 };
export const CHROME = { color: [0.85, 0.85, 0.86], metal: 1, rough: 0.12 };
/** Unpainted bumper and trim plastic. */
export const PLASTIC = { color: [0.018, 0.018, 0.02], metal: 0, rough: 0.6 };
/** A headlamp seen as one piece: bright, glassy, never dark in shade. */
export const HEADLAMP = {
  color: [0.92, 0.94, 0.96],
  metal: 0.35,
  rough: 0.12,
  emissive: [0.32, 0.33, 0.34],
};
/**
 * A headlamp that is only its flat cover, nothing modelled behind: glass
 * that mirrors the room, so it reads as a lamp and not a white panel.
 */
export const COVER = {
  color: [0.62, 0.66, 0.7],
  metal: 0.85,
  rough: 0.07,
  emissive: [0.1, 0.105, 0.11],
};
/** A clear lens over a modelled reflector. */
export const LENS = {
  color: [0.9, 0.95, 1, 0.22],
  metal: 0,
  rough: 0.04,
  emissive: [0.1, 0.1, 0.11],
};
/** The bright bowl behind a clear lens. */
export const REFLECTOR = {
  color: [0.9, 0.9, 0.92],
  metal: 1,
  rough: 0.14,
  emissive: [0.16, 0.16, 0.17],
};
export const TAIL_RED = { color: [0.5, 0.01, 0.01], metal: 0, rough: 0.18 };
export const AMBER = {
  color: [0.9, 0.3, 0.01],
  metal: 0,
  rough: 0.2,
  emissive: [0.12, 0.03, 0],
};
export const REVERSE = {
  color: [0.9, 0.9, 0.9],
  metal: 0,
  rough: 0.15,
  emissive: [0.12, 0.12, 0.12],
};

export const PLATE_FRONT = { color: [0.85, 0.85, 0.85], metal: 0, rough: 0.45 };
export const PLATE_REAR = { color: [0.9, 0.62, 0.03], metal: 0, rough: 0.45 };

/** Not a look: these triangles are taken off the car. */
export const DROP = Symbol("drop");
