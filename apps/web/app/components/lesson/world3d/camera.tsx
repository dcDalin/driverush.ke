/**
 * A scene's camera: a three-quarter view from your side of the road,
 * turned a little (`yaw`) so the street runs into the picture, framed so
 * the whole scene fits whatever the screen. On a narrow phone the two
 * ends of a long street may be cut (`trim`), so the middle, where things
 * happen, is not tiny.
 */
import { useThree } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";

export type Shot = {
  /** The part of the ground that must show (m, on the flat). */
  box: { x0: number; x1: number; z0: number; z1: number };
  /** How much above the ground must show too (m): roofs, trees. */
  tall?: number;
  /** Degrees the view turns about the vertical (negative: from the left). */
  yaw?: number;
  /** Degrees the view looks down. */
  pitch?: number;
  /** On a narrow screen, how much of each end may be cut (share of the width). */
  trim?: number;
};

const DEG = Math.PI / 180;

/** Places a perspective camera to frame `shot` at this aspect. */
export function frame(
  camera: THREE.PerspectiveCamera,
  shot: Shot,
  aspect: number,
) {
  const { box } = shot;
  const yaw = (shot.yaw ?? -18) * DEG;
  const pitch = (shot.pitch ?? 38) * DEG;
  const tall = shot.tall ?? 2;
  const narrow = aspect < 1.45;
  const reach = 1 + (narrow ? (shot.trim ?? 0.15) * 2 : 0.02);
  const centre = new THREE.Vector3(
    (box.x0 + box.x1) / 2,
    tall * 0.25,
    (box.z0 + box.z1) / 2,
  );
  // From the near side (+z), turned by the yaw, looking down by the pitch.
  const dir = new THREE.Vector3(
    Math.sin(yaw) * Math.cos(pitch),
    Math.sin(pitch),
    Math.cos(yaw) * Math.cos(pitch),
  );
  const corners: THREE.Vector3[] = [];
  for (const x of [box.x0, box.x1]) {
    for (const z of [box.z0, box.z1]) {
      for (const y of [0, tall]) corners.push(new THREE.Vector3(x, y, z));
    }
  }
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
  const fits = (d: number) => {
    camera.position.copy(centre).addScaledVector(dir, d);
    camera.lookAt(centre);
    camera.updateMatrixWorld(true);
    const v = new THREE.Vector3();
    for (const c of corners) {
      v.copy(c).project(camera);
      if (Math.abs(v.x) > reach * 0.96 || Math.abs(v.y) > 0.94 || v.z > 1) {
        return false;
      }
    }
    return true;
  };
  let lo = 2;
  let hi = 400;
  for (let i = 0; i < 30; i += 1) {
    const mid = (lo + hi) / 2;
    if (fits(mid)) hi = mid;
    else lo = mid;
  }
  fits(hi);
  camera.near = Math.max(0.3, hi * 0.05);
  camera.far = hi * 8;
  camera.updateProjectionMatrix();
}

/**
 * A camera that frames by its field of view. Asked by its flag, not by
 * `instanceof`: a camera made by another copy of three (a test's) is one too.
 */
export function isPerspective(
  camera: THREE.Camera,
): camera is THREE.PerspectiveCamera {
  return (camera as THREE.PerspectiveCamera).isPerspectiveCamera === true;
}

export function SceneCamera({ shot }: { shot: Shot }) {
  const { camera, size, invalidate } = useThree();
  React.useLayoutEffect(() => {
    if (!isPerspective(camera)) return;
    frame(camera, shot, size.width / Math.max(1, size.height));
    invalidate();
  }, [camera, shot, size.width, size.height, invalidate]);
  return null;
}
