/**
 * Standing a loaded model up in a scene: worked out once per model, never
 * per frame. Pure maths on the model as loaded (nothing in it changes).
 */
import * as THREE from "three";

import { MODEL_FILES } from "./world-assets.gen";

/** Whether a motorbike model is built (else the boda is made by hand). */
export const HAS_BODA_BIKE = Boolean(MODEL_FILES.boda);

const BOX = new THREE.Box3();
const LOCAL = new THREE.Box3();
const SIZE = new THREE.Vector3();
const MIDDLE = new THREE.Vector3();

/**
 * How to stand a model on the ground at its middle, `height` tall (or
 * `length` long): its scale, where its own origin goes (in the scaled
 * frame), and which way it is long. Measures what is drawn, skinned meshes
 * as posed. Worked out once per model (a `useMemo`), never per frame.
 */
export function fitOf(
  root: THREE.Object3D,
  size: { height?: number; length?: number },
): {
  scale: number;
  offset: [number, number, number];
  along: "x" | "z";
  /** Its size once scaled (m): across (x) and along (z). */
  across: number;
  deep: number;
} {
  root.updateMatrixWorld(true);
  BOX.makeEmpty();
  root.traverse((n) => {
    const mesh = n as THREE.SkinnedMesh;
    if (!mesh.isMesh) return;
    if (mesh.isSkinnedMesh) {
      mesh.computeBoundingBox();
      LOCAL.copy(mesh.boundingBox!);
    } else {
      mesh.geometry.computeBoundingBox();
      LOCAL.copy(mesh.geometry.boundingBox!);
    }
    BOX.union(LOCAL.applyMatrix4(mesh.matrixWorld));
  });
  BOX.getSize(SIZE);
  BOX.getCenter(MIDDLE);
  const scale = size.height
    ? size.height / Math.max(SIZE.y, 1e-3)
    : (size.length ?? 1) / Math.max(SIZE.x, SIZE.z, 1e-3);
  return {
    scale,
    offset: [-MIDDLE.x, -BOX.min.y, -MIDDLE.z],
    along: SIZE.x >= SIZE.z ? "x" : "z",
    across: SIZE.x * scale,
    deep: SIZE.z * scale,
  };
}
