/**
 * An empty marker where something fixed stands (a pole, a trunk), for the
 * development check that nothing is driven into it (`overlap-watch.ts`).
 * Draws nothing; in a build it is not there at all.
 */
import * as React from "react";
import * as THREE from "three";

import { markStill, WATCHING } from "./overlap-watch";

export function Still({
  name,
  x,
  z,
  r,
  hl,
  hw,
  yaw = 0,
}: {
  name: string;
  /** Where it stands (m, in the parent's frame). */
  x: number;
  z: number;
  /** A post's half width (m). */
  r?: number;
  /** Or a footprint's half sizes along its own x and z (m). */
  hl?: number;
  hw?: number;
  yaw?: number;
}) {
  const object = React.useMemo(() => {
    const o = new THREE.Object3D();
    markStill(
      o,
      name,
      r !== undefined ? { r } : { hl: hl ?? 0.2, hw: hw ?? 0.2 },
    );
    return o;
  }, [name, r, hl, hw]);
  if (!WATCHING) return null;
  return (
    <primitive object={object} position={[x, 0, z]} rotation={[0, yaw, 0]} />
  );
}
