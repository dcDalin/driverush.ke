/**
 * A Rapier world in Node, with no React and no WebGL: for tests of the pure
 * physics logic the scenes and the board run inside `<SteppedPhysics>` (the
 * drivers, the board car's handling, the referee). Same package and version
 * as `@react-three/rapier` uses, so a body behaves here as it does on a phone.
 *
 *   const { rapier, world } = await rapierWorld();
 *   const body = world.createRigidBody(rapier.RigidBodyDesc.dynamic());
 *   stepWorld(world, 60); // one second at 1/60 s
 *
 * Rapier is loaded from where `@react-three/rapier` finds it: a bare
 * `@dimforge/rapier3d-compat` import can resolve to another, older copy
 * (three's types bring one), whose API differs.
 */
import { createRequire } from "node:module";

import type { RapierContext } from "@react-three/rapier";

import { STEP } from "~/lib/three/stepped-physics";

export type Rapier = RapierContext["rapier"];
type World = RapierContext["world"];

let loaded: Promise<Rapier> | null = null;

/** The Rapier `@react-three/rapier` uses, its WebAssembly ready. */
export function loadRapier(): Promise<Rapier> {
  loaded ??= (async () => {
    const here = createRequire(import.meta.url);
    const beside = createRequire(here.resolve("@react-three/rapier"));
    const rapier = beside("@dimforge/rapier3d-compat") as Rapier;
    await rapier.init();
    return rapier;
  })();
  return loaded;
}

export async function rapierWorld(
  gravity: { x: number; y: number; z: number } = { x: 0, y: -9.81, z: 0 },
): Promise<{ rapier: Rapier; world: World }> {
  const rapier = await loadRapier();
  const world = new rapier.World(gravity);
  world.timestep = STEP;
  return { rapier, world };
}

/** Steps a world `steps` times at the scenes' fixed 1/60 s. */
export function stepWorld(
  world: World,
  steps: number,
  each?: (step: number) => void,
): void {
  for (let i = 0; i < steps; i++) {
    each?.(i);
    world.step();
  }
}
