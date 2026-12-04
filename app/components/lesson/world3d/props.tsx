/**
 * Standing things in a theory scene: lamps, shrubs, a football. Each model
 * is loaded once (the shared cache) and drawn as a drei `<Clone>` of it,
 * sized to real life.
 */
import { Clone } from "@react-three/drei";
import * as React from "react";

import type { BoardTier } from "~/lib/board/quality";
import { useAnyModel } from "~/lib/three/use-model";

import type { PropSpec } from "./catalog";
import { fitOf } from "./fit";

export function Prop({
  spec,
  x,
  z,
  y = 0,
  heading = 0,
  tier,
}: {
  spec: PropSpec;
  x: number;
  z: number;
  y?: number;
  /** Degrees on the flat, as the scenes write it (90 faces you). */
  heading?: number;
  tier: BoardTier;
}) {
  const gltf = useAnyModel(spec.src);
  const fit = React.useMemo(
    () => fitOf(gltf.scene, { height: spec.height }),
    [gltf, spec.height],
  );
  const shadows = tier === "high";
  return (
    <group
      position={[x, y, z]}
      // The kits' models face +z: toward you at heading 90.
      rotation={[0, ((90 - heading) * Math.PI) / 180, 0]}
    >
      <group scale={fit.scale}>
        <Clone
          object={gltf.scene}
          position={fit.offset}
          castShadow={shadows}
          receiveShadow={shadows}
        />
      </group>
    </group>
  );
}
