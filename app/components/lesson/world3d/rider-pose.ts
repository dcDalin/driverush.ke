/**
 * Sits one of the scenes' people (Rocketbox's biped, or Quaternius' rig)
 * astride a boda boda:
 * thighs forward along the seat, shins down to the foot pegs, arms out to
 * the handlebars, a slight lean forward. Their models have no sitting
 * clip, so the pose is set on the bones, once, from their standing one.
 *
 * Used by the boda in 3D (`actors.tsx`).
 */
import type * as THREE from "three";
import { Quaternion, Vector3 } from "three";

const DEG = Math.PI / 180;

/**
 * Each bone and how far it turns, in degrees, about the rider's own
 * sideways axis (its x: the models face +z; or its forward z), in this
 * order: a thigh forward, then its shin back down, and so on. The file's
 * bones are each turned their own way, so the turns are about the rider's
 * axes, not the bone's. Names as three.js loads them: it drops the dots
 * ("UpperLeg.L" in the file is "UpperLegL").
 */
const SEATED: [string, number, ("x" | "z")?][] = [
  ["Abdomen", 10],
  ["Chest", 6],
  ["UpperLegL", -84],
  ["UpperLegR", -84],
  ["LowerLegL", 88],
  ["LowerLegR", 88],
  ["UpperArmL", -48],
  ["UpperArmR", -48],
  ["LowerArmL", -28],
  ["LowerArmR", -28],
  // Rocketbox's biped, as three.js names it (spaces become underscores).
  ["Bip01_Spine1", 10],
  ["Bip01_L_Thigh", -84],
  ["Bip01_R_Thigh", -84],
  ["Bip01_L_Calf", 88],
  ["Bip01_R_Calf", 88],
  ["Bip01_L_UpperArm", -48],
  ["Bip01_R_UpperArm", -48],
  ["Bip01_L_Forearm", -28],
  ["Bip01_R_Forearm", -28],
];

/**
 * Turns a bone about an axis of the world, whatever its parents' turns
 * (three's `rotateOnWorldAxis` assumes a parent that is not turned).
 */
function turnAbout(bone: THREE.Object3D, axis: THREE.Vector3, angle: number) {
  const parent = bone.parent;
  const parentTurn = parent
    ? parent.getWorldQuaternion(new Quaternion())
    : new Quaternion();
  const world = bone.getWorldQuaternion(new Quaternion());
  const turned = new Quaternion().setFromAxisAngle(axis, angle).multiply(world);
  bone.quaternion.copy(parentTurn.invert().multiply(turned));
  bone.updateMatrixWorld(true);
}

/**
 * Turns `root`'s bones into the seated pose (call it once, standing). Returns
 * where its hips are then, in `root`'s own units, or null if it has no rig.
 */
export function seatRider(root: THREE.Object3D): THREE.Vector3 | null {
  root.updateMatrixWorld(true);
  const turn = root.getWorldQuaternion(new Quaternion());
  const side = new Vector3(1, 0, 0).applyQuaternion(turn).normalize();
  const ahead = new Vector3(0, 0, 1).applyQuaternion(turn).normalize();

  // The feet hang from the root in this rig (it is made for IK), not from
  // the shins: they would stay on the ground and stretch the legs. Each
  // foot's place and turn is kept as seen from its shin, and put back.
  const feet = (["L", "R"] as const).flatMap((s) => {
    const shin = root.getObjectByName(`LowerLeg${s}`);
    const foot = root.getObjectByName(`Foot${s}`);
    if (!shin || !foot) return [];
    const at = shin.worldToLocal(foot.getWorldPosition(new Vector3()));
    const turned = shin
      .getWorldQuaternion(new Quaternion())
      .invert()
      .multiply(foot.getWorldQuaternion(new Quaternion()));
    return [{ shin, foot, at, turned }];
  });

  let posed = false;
  for (const [name, degrees, axis = "x"] of SEATED) {
    const bone = root.getObjectByName(name);
    if (!bone) continue;
    turnAbout(bone, axis === "x" ? side : ahead, degrees * DEG);
    posed = true;
  }
  if (!posed) return null;

  root.updateMatrixWorld(true);
  for (const { shin, foot, at, turned } of feet) {
    const parent = foot.parent;
    if (!parent) continue;
    const place = shin.localToWorld(at.clone());
    const facing = shin.getWorldQuaternion(new Quaternion()).multiply(turned);
    foot.position.copy(parent.worldToLocal(place));
    foot.quaternion.copy(
      parent.getWorldQuaternion(new Quaternion()).invert().multiply(facing),
    );
    foot.updateMatrixWorld(true);
  }

  root.updateMatrixWorld(true);
  const hips =
    root.getObjectByName("Hips") ?? root.getObjectByName("Bip01_Pelvis");
  return hips ? root.worldToLocal(hips.getWorldPosition(new Vector3())) : null;
}
