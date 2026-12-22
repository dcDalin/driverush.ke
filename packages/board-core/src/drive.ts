/**
 * A car driven on the flat board, for screens with no physics (the live
 * class's 2D board): a kinematic bicycle model with the board car's own
 * numbers (`CAR`), stick in, pose out. The 3D table's car is Rapier's
 * (`@workspace/board-3d/physics`); this one only rolls, so it touches
 * nothing and the referee judges it from where it is (`road-rules.ts`
 * needs no contacts for lines, lanes, stop lines and direction).
 */
import { CAR, type CarInput, type CarState, lockAt, speedCeiling } from "./car";
import { BOUNDS } from "./full-board";

/** A stick (x right, y forward, each -1 to 1) as the car's controls. */
export function stickInput(x: number, y: number): CarInput {
  const ax = Math.max(-1, Math.min(1, x));
  const ay = Math.max(-1, Math.min(1, y));
  return {
    steer: ax,
    throttle: ay > 0.05 ? ay : ay < -0.05 ? ay : 0,
    brake: 0,
  };
}

/** Keys held (arrows or WASD) as a stick. */
export function keysStick(keys: {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
}): { x: number; y: number } {
  return {
    x: (keys.right ? 1 : 0) - (keys.left ? 1 : 0),
    y: (keys.up ? 1 : 0) - (keys.down ? 1 : 0),
  };
}

const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v));

/**
 * One step of `dt` seconds. Throttle forward speeds up to `maxSpeed` on a
 * straight and `cruise` while steering (`speedCeiling`); pulled back it
 * brakes, then reverses at walking pace once stopped; let go it coasts down.
 * The front wheels follow the stick at `steerRate`, with less lock at speed
 * (`lockAt`). The car stays inside the board's frame.
 */
export function carStep(car: CarState, input: CarInput, dt: number): CarState {
  const want = input.steer * lockAt(Math.abs(car.speed));
  const turn = CAR.steerRate * dt;
  const steer = car.steer + clamp(want - car.steer, -turn, turn);

  let speed = car.speed;
  const t = input.throttle;
  if (t > 0) {
    const ceiling = speedCeiling(input.steer) * t;
    speed =
      speed < 0
        ? Math.min(0, speed + CAR.brake * dt)
        : speed > ceiling
          ? Math.max(ceiling, speed - CAR.shed * dt)
          : Math.min(ceiling, speed + CAR.accel * dt);
  } else if (t < 0) {
    speed =
      speed > 0
        ? Math.max(0, speed - CAR.brake * dt)
        : Math.max(-CAR.reverseSpeed * -t, speed - CAR.accel * dt);
  } else {
    const slow = CAR.coast * dt;
    speed = Math.abs(speed) <= slow ? 0 : speed - Math.sign(speed) * slow;
  }
  if (input.brake > 0) {
    const b = CAR.brake * input.brake * dt;
    speed = Math.abs(speed) <= b ? 0 : speed - Math.sign(speed) * b;
  }

  // Heading is a compass bearing: 0 up the board (-z), clockwise.
  const heading = car.heading + (speed / CAR.wheelbase) * Math.tan(steer) * dt;
  const half = CAR.length / 2;
  const x = clamp(
    car.x + Math.sin(heading) * speed * dt,
    BOUNDS.x0 + half,
    BOUNDS.x1 - half,
  );
  const z = clamp(
    car.z - Math.cos(heading) * speed * dt,
    BOUNDS.z0 + half,
    BOUNDS.z1 - half,
  );
  const stuck =
    x !== car.x + Math.sin(heading) * speed * dt ||
    z !== car.z - Math.cos(heading) * speed * dt;
  return { x, z, heading, speed: stuck ? 0 : speed, steer };
}
