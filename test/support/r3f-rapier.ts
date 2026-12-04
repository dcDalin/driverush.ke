/**
 * The Rapier that `@react-three/rapier` itself runs, loaded in Node for
 * headless tests of code that also drives `<RigidBody>`s in a scene (the
 * board's car: `app/lib/board/physics.ts`).
 *
 * Resolved from `@react-three/rapier`'s own folder, so it is always the copy
 * the scenes use, typed as the scenes type it: a different copy of Rapier
 * hoisted to the top of `node_modules` (one comes with `@types/three`) would
 * build bodies the board's code cannot take.
 */
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

import type { RapierContext } from "@react-three/rapier";

export type R3fRapier = RapierContext["rapier"];

let loading: Promise<R3fRapier> | null = null;

export function r3fRapier(): Promise<R3fRapier> {
  loading ??= (async () => {
    const here = createRequire(import.meta.url);
    const fiber = here.resolve("@react-three/rapier");
    const path = createRequire(fiber).resolve("@dimforge/rapier3d-compat");
    const loaded = (await import(pathToFileURL(path).href)) as {
      default?: R3fRapier;
    } & R3fRapier;
    const rapier = loaded.default ?? loaded;
    await rapier.init();
    return rapier;
  })();
  return loading;
}
