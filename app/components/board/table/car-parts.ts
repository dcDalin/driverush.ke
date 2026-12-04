/**
 * The moving parts of a car on the table, handed to the scene's frame by
 * whichever car is showing (`<BoardCar>`'s model, or `<CarFromCode>`): the
 * wheels to roll, the front hubs to steer, the tail lamps to light. The
 * frame moves them through refs, never through React.
 */
import type * as THREE from "three";

export type CarParts = {
  /** All four wheels: turn each about its `x` to roll it. */
  wheels: THREE.Object3D[];
  /** The front pair's hubs: turn each about its `y` to steer it. */
  steering: THREE.Object3D[];
  /** The tail lamps, lit when the car brakes or backs up. */
  tail: THREE.MeshStandardMaterial | null;
  /** The wheels' radius in metres, when a wheel does not carry its own. */
  wheelRadius: number;
  /** How many times a wheel's pattern repeats in one turn, when known. */
  spokes?: number;
};

/** How far a wheel rolls for each radian it turns, in metres. */
export const WHEEL_RADIUS = 0.32;

/**
 * The most a wheel turns in one frame, as a share of the angle its pattern
 * repeats at (72 degrees for five spokes, 36 for ten). A turn of more than
 * half a repeat between two frames reads as the wheel going backwards, and
 * one near it as a flicker; under a third, every wheel plainly rolls forward
 * at any speed and frame rate. Past that speed it just holds its pace, so a
 * rim with few spokes is let turn faster than one with many.
 */
export const ROLL_SHARE = 0.3;
/** For a car whose model does not say (`extras.spokes`): the busiest rim. */
export const SPOKES = 10;
/** The front wheels turn less than the real lock, so they stay inside the arches. */
export const MAX_STEER_SHOWN = 0.45;

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));

/** The most a wheel of this car may turn in one frame, radians. */
export function rollLimit(parts: CarParts): number {
  return ((2 * Math.PI) / (parts.spokes ?? SPOKES)) * ROLL_SHARE;
}

/** Roll a car's wheels as if it had just travelled `distance` metres forward. */
export function rollWheels(parts: CarParts, distance: number): void {
  const most = rollLimit(parts);
  // The nose points down -z, so rolling forward turns the top of the wheel that way.
  for (const wheel of parts.wheels) {
    // Each by its own radius: a smaller wheel turns faster over the same road.
    const own = wheel.userData.radius;
    const radius = typeof own === "number" ? own : parts.wheelRadius;
    wheel.rotation.x -= clamp(distance / radius, -most, most);
  }
}

/** Turn the front wheels to `steer` radians (positive steers right). */
export function steerWheels(parts: CarParts, steer: number): void {
  const lock = clamp(steer, -MAX_STEER_SHOWN, MAX_STEER_SHOWN);
  for (const hub of parts.steering) hub.rotation.y = -lock;
}

/** A fresh, empty set of parts, filled in as a car mounts. */
export function emptyParts(): CarParts {
  return { wheels: [], steering: [], tail: null, wheelRadius: WHEEL_RADIUS };
}
