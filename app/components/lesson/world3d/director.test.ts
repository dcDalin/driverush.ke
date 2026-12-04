import * as THREE from "three";
import { describe, expect, it } from "vitest";

import {
  aimOf,
  beatWeight,
  CRANE_SECONDS,
  onYourCar,
  OPENING_SECONDS,
  openingShot,
  openingWeight,
  pushedIn,
} from "./director-shots";

const pose = () => ({
  position: new THREE.Vector3(),
  quaternion: new THREE.Quaternion(),
});

/** A camera high over the road, looking down at the origin. */
function framing() {
  const p = pose();
  p.position.set(0, 18, 24);
  p.quaternion.setFromRotationMatrix(
    new THREE.Matrix4().lookAt(
      p.position,
      new THREE.Vector3(0, 0.7, 0),
      new THREE.Vector3(0, 1, 0),
    ),
  );
  return p;
}

describe("the scenes' director", () => {
  it("moves in around a moment and is back to the framing after", () => {
    const beat = { at: 5, focus: ["you"], strength: 1 };
    expect(beatWeight(beat, 3)).toBe(0);
    expect(beatWeight(beat, 4.6)).toBeGreaterThan(0);
    expect(beatWeight(beat, 5.5)).toBe(1);
    expect(beatWeight(beat, 9)).toBe(0);
    // Smooth: no step bigger than a frame's worth anywhere.
    for (let t = 3; t < 9; t += 1 / 60) {
      expect(
        Math.abs(beatWeight(beat, t + 1 / 60) - beatWeight(beat, t)),
      ).toBeLessThan(0.05);
    }
  });

  it("opens close on your car, then hands back to the framing within two seconds", () => {
    expect(openingWeight(0)).toBe(1);
    expect(openingWeight(1)).toBeGreaterThan(0);
    expect(openingWeight(1)).toBeLessThan(1);
    expect(openingWeight(2)).toBe(0);
  });

  it("pushes in toward the moment, never nearer than seven metres", () => {
    const base = framing();
    const focus = new THREE.Vector3(0, 0.8, 0);
    const before = base.position.distanceTo(focus);
    const half = pushedIn(base, focus, 0.5, pose());
    expect(half.position.distanceTo(focus)).toBeLessThan(before);
    const full = pushedIn(base, new THREE.Vector3(0, 17, 22), 1, pose());
    expect(
      full.position.distanceTo(new THREE.Vector3(0, 17, 22)),
    ).toBeGreaterThanOrEqual(
      Math.min(7, base.position.distanceTo(new THREE.Vector3(0, 17, 22))) -
        1e-6,
    );
    // Nothing at all at zero.
    const none = pushedIn(base, focus, 0, pose());
    expect(none.position.distanceTo(base.position)).toBeLessThan(1e-9);
    expect(none.quaternion.angleTo(base.quaternion)).toBeLessThan(1e-9);
  });

  it("frames your car close and looks straight at it", () => {
    const close = onYourCar(
      framing(),
      { x: 3, z: -2 },
      { aspect: 4 / 3, halfV: (40 * Math.PI) / 360 },
      0,
      pose(),
    );
    const car = new THREE.Vector3(3, 0.7, -2);
    expect(close.position.distanceTo(car)).toBeLessThan(14);
    const looking = new THREE.Vector3(0, 0, -1).applyQuaternion(
      close.quaternion,
    );
    const toCar = car.clone().sub(close.position).normalize();
    expect(looking.angleTo(toCar)).toBeLessThan(0.01);
  });

  it("knows what a camera looks at on the road", () => {
    const aim = aimOf(framing(), new THREE.Vector3());
    expect(aim.x).toBeCloseTo(0, 6);
    expect(aim.y).toBeCloseTo(0.7, 6);
    expect(aim.z).toBeCloseTo(0, 6);
  });

  const view = { aspect: 4 / 3, halfV: (40 * Math.PI) / 360 };
  const car = { x: 3, z: -2 };

  it("opens locked onto your car, close, looking straight at it", () => {
    const first = openingShot(0, framing(), car, view, pose());
    const target = new THREE.Vector3(3, 0.7, -2);
    expect(first.position.distanceTo(target)).toBeLessThan(14);
    const looking = new THREE.Vector3(0, 0, -1).applyQuaternion(
      first.quaternion,
    );
    expect(
      looking.angleTo(target.clone().sub(first.position).normalize()),
    ).toBeLessThan(0.01);
  });

  it("lands exactly on the scene's own framing, car or crane", () => {
    const base = framing();
    for (const [seconds, who] of [
      [OPENING_SECONDS, car],
      [CRANE_SECONDS, null],
    ] as const) {
      const end = openingShot(seconds, base, who, view, pose());
      expect(end.position.distanceTo(base.position)).toBeLessThan(1e-6);
      expect(end.quaternion.angleTo(base.quaternion)).toBeLessThan(1e-6);
    }
  });

  it("never jumps: under a metre and a few degrees a frame, all the way", () => {
    const base = framing();
    for (const [seconds, who] of [
      [OPENING_SECONDS, car],
      [CRANE_SECONDS, null],
    ] as const) {
      let last = openingShot(0, base, who, view, pose());
      for (let t = 1 / 60; t <= seconds; t += 1 / 60) {
        const now = openingShot(t, base, who, view, pose());
        expect(now.position.distanceTo(last.position)).toBeLessThan(1);
        expect(now.quaternion.angleTo(last.quaternion)).toBeLessThan(0.06);
        last = now;
      }
    }
  });
});
