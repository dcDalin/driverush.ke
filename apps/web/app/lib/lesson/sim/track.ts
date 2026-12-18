/**
 * A track: where an actor is through a run, one key a sample (30 a
 * second from the physics, or a few by hand), in the scene's own units on
 * the flat. The 3D scenes read it (`world3d/sample.ts`), with the physics'
 * pose for the rest of the body.
 */
export type Key = {
  /** Seconds from the start. */
  t: number;
  x: number;
  y: number;
  /** Degrees, clockwise; 0 is heading right. */
  r?: number;
  /** How the stretch that starts at this key is driven. */
  ease?: string;
  /** How much of it shows (0 to 1), for something that comes into sight. */
  o?: number;
};

export type Track = readonly Key[];
