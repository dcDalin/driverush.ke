/**
 * Standing things in a theory scene: trees, lamps, shops, onlookers. Each
 * model is loaded once and placed as a copy, sized to real life.
 */
import * as React from "react";
import * as THREE from "three";

import type { BoardTier } from "~/lib/board/quality";

import { useGltf } from "./actors";
import type { PropSpec } from "./catalog";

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
  const gltf = useGltf(spec.src);
  const object = React.useMemo(() => {
    const model = gltf.scene.clone(true);
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const centre = box.getCenter(new THREE.Vector3());
    model.position.set(-centre.x, -box.min.y, -centre.z);
    const inner = new THREE.Group();
    inner.add(model);
    inner.scale.setScalar(spec.height / Math.max(size.y, 0.001));
    const group = new THREE.Group();
    group.add(inner);
    group.traverse((n) => {
      if ((n as THREE.Mesh).isMesh) {
        n.castShadow = tier === "high";
        n.receiveShadow = tier === "high";
      }
    });
    return group;
  }, [gltf, spec, tier]);
  return (
    <primitive
      object={object}
      position={[x, y, z]}
      // The kits' models face +z: toward you at heading 90.
      rotation={[0, ((90 - heading) * Math.PI) / 180, 0]}
    />
  );
}
