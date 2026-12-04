/**
 * The board's drive with no scene, for its tests: Rapier handed to
 * `physics.ts` (the copy `@react-three/rapier` runs) and the physics code
 * loaded, so `runtime.tick` builds and steps a world of its own.
 *
 *   beforeAll(() => boardPhysics());
 */
import { setRapier } from "~/lib/board/physics";
import { loadPhysics } from "~/lib/board/runtime";

import { r3fRapier } from "./r3f-rapier";

export async function boardPhysics(): Promise<void> {
  setRapier(await r3fRapier());
  await loadPhysics();
}
