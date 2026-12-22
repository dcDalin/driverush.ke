/**
 * The car, as numbers: its size, how it pulls and stops, and the state the
 * scene draws from. `physics.ts` moves it; this file only describes it.
 */

export const CAR = {
  length: 4.2,
  width: 1.8,
  wheelbase: 2.6,
  /**
   * Metres a second through bends, and whenever the wheels are turned: about
   * 25 km/h, calm enough to place on a board.
   */
  cruise: 7,
  /**
   * Top speed, only on a straight with the wheels straight: about 43 km/h
   * (owner, 2026-12-21: straights took too long at 25). Turning the wheels
   * brings the car back down to `cruise` (`speedCeiling`).
   */
  maxSpeed: 12,
  /** Top speed in reverse: walking pace, for parking. */
  reverseSpeed: 2.2,
  accel: 5,
  brake: 9,
  /** Slowing with the joystick only lightly pushed. */
  coast: 1.2,
  /** Above the ceiling the wheels allow, speed comes off this fast, m/s². */
  shed: 4.5,
  /** Full lock at a crawl, in radians. */
  maxSteer: 0.6,
  /** How much of the lock is lost by `cruise`. */
  steerFade: 0.3,
  /** How fast the front wheels follow the joystick, radians a second. */
  steerRate: 3.2,
} as const;

/** Asked for this little steer (of a full -1 to 1), the car counts as straight. */
const STRAIGHT_STEER = 0.08;
/** And from this much on, it is turning: back to `CAR.cruise`. */
const TURNING_STEER = 0.3;

/**
 * The fastest the engine takes the car with this much steer asked for:
 * `CAR.maxSpeed` running straight, `CAR.cruise` once turning, in between
 * for a lane change's gentle steer.
 */
export function speedCeiling(steer: number): number {
  const s = Math.abs(steer);
  const straight = Math.max(
    0,
    Math.min(1, (TURNING_STEER - s) / (TURNING_STEER - STRAIGHT_STEER)),
  );
  return CAR.cruise + (CAR.maxSpeed - CAR.cruise) * straight;
}

/**
 * Full lock, in radians, at a forward speed. Up to `cruise` it fades by
 * `steerFade` as it always has; above, it shrinks with the square of the
 * speed, so the hardest turn at speed pulls no harder sideways than one at
 * `cruise` (a car at 43 km/h changes lanes, it does not spin).
 */
export function lockAt(speed: number): number {
  const v = Math.max(0, speed);
  const fade = 1 - CAR.steerFade * Math.min(1, v / CAR.cruise);
  const fast = v > CAR.cruise ? (CAR.cruise / v) ** 2 : 1;
  return CAR.maxSteer * fade * fast;
}

export type CarState = {
  x: number;
  z: number;
  /** Compass bearing, radians. */
  heading: number;
  /** Speed along the car, metres a second. Negative when reversing. */
  speed: number;
  /** Front wheel angle. Positive steers right. */
  steer: number;
};

export type CarInput = {
  /** -1 full left to 1 full right. */
  steer: number;
  /** 0 to 1 going forward. Below 0 asks for reverse gear, down to -1. */
  throttle: number;
  /** 0 to 1. */
  brake: number;
};
