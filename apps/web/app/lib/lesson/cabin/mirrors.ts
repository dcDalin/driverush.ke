/**
 * The cabin's mirrors, set as a driver sets them from the seat (chapter 5,
 * the cockpit drill): each glass turned so that, from the driver's eyes,
 * it shows what it is for. The rear-view mirror holds the whole back
 * window; each door mirror the lane behind, with a sliver of the car's own
 * side at its inner edge. The source model leaves them as it found them
 * (the inside one at the seat backs, the left one at the ground).
 *
 * A flat mirror shows the eye what lies along the eye's line reflected in
 * the glass, so the glass faces halfway between the eye and what it should
 * show.
 *
 * Frame: the cabin file's (metres, nose down -z, the driver on +x).
 */
import * as THREE from "three";

type Vec = readonly [number, number, number];

/** What each mirror shows the driver, as a point it is aimed at. */
export const MIRROR_AIMS: Readonly<Record<string, Vec>> = {
  // The middle of the back window, a little below its top.
  mirror_rear: [0, 1.06, 1.45],
  // The lane beside and behind the car, the car's own side just in view.
  mirror_right: [2.1, 0.85, 16],
  // The passenger side's mirror looks wider of the car: it is further
  // from the eye, so the same turn shows more of the car.
  mirror_left: [-2.6, 0.85, 16],
};

const at = new THREE.Vector3();
const toEye = new THREE.Vector3();
const toAim = new THREE.Vector3();

/**
 * Turns each mirror's glass (`mirror_<name>` pivots, z out of the glass)
 * to face halfway between `eye` and its aim. Returns how many it set.
 */
export function aimMirrors(
  scene: THREE.Object3D,
  eye: Vec,
  aims: Readonly<Record<string, Vec>> = MIRROR_AIMS,
): number {
  let set = 0;
  scene.updateWorldMatrix(true, true);
  for (const [name, aim] of Object.entries(aims)) {
    const glass = scene.getObjectByName(name);
    if (!glass) continue;
    glass.getWorldPosition(at);
    toEye
      .set(...eye)
      .sub(at)
      .normalize();
    toAim
      .set(...aim)
      .sub(at)
      .normalize();
    // Object3D.lookAt points an object's +z at a point.
    glass.lookAt(toEye.add(toAim).normalize().add(at));
    set += 1;
  }
  return set;
}
