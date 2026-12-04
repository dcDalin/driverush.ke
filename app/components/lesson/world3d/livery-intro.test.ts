import * as THREE from "three";
import { describe, expect, it } from "vitest";

import { INTRO_SECONDS, introPose } from "./livery-intro";

const car = { x: 10, z: 6, heading: 0 };
const end = {
  position: new THREE.Vector3(14, 30, 40),
  quaternion: new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().lookAt(
      new THREE.Vector3(14, 30, 40),
      new THREE.Vector3(18, 0, 8),
      new THREE.Vector3(0, 1, 0),
    ),
  ),
};
const view = { aspect: 16 / 10, halfV: (30 * Math.PI) / 360 };
const pose = () => ({
  position: new THREE.Vector3(),
  quaternion: new THREE.Quaternion(),
});

describe("the opening look at your car", () => {
  it("starts close on the car, looking at it", () => {
    const p = pose();
    introPose(0, car, end, view, p);
    const toCar = new THREE.Vector3(car.x, 0.7, car.z).sub(p.position);
    expect(toCar.length()).toBeLessThan(16);
    const facing = new THREE.Vector3(0, 0, -1).applyQuaternion(p.quaternion);
    expect(facing.dot(toCar.normalize())).toBeGreaterThan(0.99);
    // Low: never from overhead.
    expect(p.position.y).toBeLessThan(5);
  });

  it("ends exactly on the scene's own framing", () => {
    const p = pose();
    introPose(INTRO_SECONDS, car, end, view, p);
    expect(p.position.distanceTo(end.position)).toBeLessThan(1e-6);
    expect(p.quaternion.angleTo(end.quaternion)).toBeLessThan(1e-6);
  });

  it("moves without a jump from one frame to the next", () => {
    const a = pose();
    const b = pose();
    let worst = 0;
    for (let t = 0; t < INTRO_SECONDS; t += 1 / 60) {
      introPose(t, car, end, view, a);
      introPose(t + 1 / 60, car, end, view, b);
      worst = Math.max(worst, a.position.distanceTo(b.position));
    }
    // At most about 50 m a second, eased: no cut.
    expect(worst).toBeLessThan(1);
  });
});
