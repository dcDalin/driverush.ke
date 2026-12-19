/**
 * The board's drive with no scene, for its tests: Rapier handed to
 * `physics.ts` (the copy `@react-three/rapier` runs) and the physics code
 * loaded, so `runtime.tick` builds and steps a world of its own.
 *
 *   beforeAll(() => boardPhysics());
 */
import { setRapier } from "@workspace/board-3d/physics";

import { loadPhysics } from "~/lib/board/runtime";

import { loadRapier } from "./rapier-world";

export async function boardPhysics(): Promise<void> {
  setRapier(await loadRapier());
  await loadPhysics();
}
