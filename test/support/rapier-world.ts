/**
 * A Rapier world in Node, with no React and no WebGL: for tests of the pure
 * physics logic the scenes and the board run inside `<SteppedPhysics>` (the
 * drivers, the board car's handling, the referee). Same package and version
 * as `@react-three/rapier` uses, so a body behaves here as it does on a phone.
 *
 *   const { rapier, world } = await rapierWorld();
 *   const body = world.createRigidBody(rapier.RigidBodyDesc.dynamic());
 *   stepWorld(world, 60); // one second at 1/60 s
 */
import RAPIER from "@dimforge/rapier3d-compat";

import { STEP } from "~/lib/three/stepped-physics";

let ready: Promise<void> | null = null;

export type Rapier = typeof RAPIER;

export async function rapierWorld(
  gravity: { x: number; y: number; z: number } = { x: 0, y: -9.81, z: 0 },
): Promise<{ rapier: Rapier; world: RAPIER.World }> {
  ready ??= RAPIER.init();
  await ready;
  const world = new RAPIER.World(gravity);
  world.timestep = STEP;
  return { rapier: RAPIER, world };
}

/** Steps a world `steps` times at the scenes' fixed 1/60 s. */
export function stepWorld(
  world: RAPIER.World,
  steps: number,
  each?: (step: number) => void,
): void {
  for (let i = 0; i < steps; i++) {
    each?.(i);
    world.step();
  }
}
