/**
 * The director's shots in a frame loop, as the table films them: a shot
 * glides in from the seat's view over `GLIDE` seconds and lands on its own
 * pose, and a per-frame shot sets the camera's whole pose every frame.
 */
import { useFrame, useThree } from "@react-three/fiber";
import { afterEach, describe, expect, it } from "vitest";

import {
  type CameraPose,
  direct,
  directorFrame,
  GLIDE,
  resetDirector,
  still,
} from "~/lib/board/director";

import { renderScene, step } from "../../../../test/support/r3f";

const SEAT: CameraPose = { at: [0, 80, 80], aim: [0, 0, 0], fov: 32 };
const SHOT: CameraPose = { at: [10, 4, 20], aim: [10, 0.6, 12], fov: 34 };

/** Films what the director says, as the table's camera frame does. */
function Camera() {
  const camera = useThree((s) => s.camera);
  useFrame((_, dt) => {
    const directed = directorFrame(
      {
        car: { x: 10, z: 12, heading: 0 },
        centre: { x: 0, z: 0 },
        aspect: 0.6,
      },
      SEAT,
      dt,
      false,
    );
    const pose = directed?.pose ?? SEAT;
    camera.position.set(...pose.at);
    camera.lookAt(...pose.aim);
  }, -2);
  return null;
}

afterEach(() => resetDirector());

describe("the director in a frame loop", () => {
  it("glides to the shot's pose and lands on it after the glide", async () => {
    let seen: number[] = [];
    function Read() {
      const lens = useThree((s) => s.camera);
      useFrame(() => {
        seen = lens.position.toArray();
      }, -1);
      return null;
    }
    const r = await renderScene(
      <>
        <Camera />
        <Read />
      </>,
    );
    direct({ ...still(SHOT), cut: false });
    // Halfway through the glide: between the seat and the shot.
    const frames = Math.round((GLIDE * 60) / 2);
    await step(r, frames);
    expect(seen[1]).toBeLessThan(SEAT.at[1]);
    expect(seen[1]).toBeGreaterThan(SHOT.at[1]);
    // After the whole glide it is the shot's pose exactly.
    await step(r, frames + 2);
    expect(seen[0]).toBeCloseTo(SHOT.at[0]);
    expect(seen[1]).toBeCloseTo(SHOT.at[1]);
    expect(seen[2]).toBeCloseTo(SHOT.at[2]);
  });

  it("goes back to the seat's view when the shot ends", async () => {
    let seen: number[] = [];
    function Read() {
      const lens = useThree((s) => s.camera);
      useFrame(() => {
        seen = lens.position.toArray();
      }, -1);
      return null;
    }
    const r = await renderScene(
      <>
        <Camera />
        <Read />
      </>,
    );
    direct(still(SHOT));
    await step(r, 2);
    expect(seen[1]).toBeCloseTo(SHOT.at[1]);
    direct(null);
    await step(r, Math.ceil(GLIDE * 60) + 2);
    expect(seen[1]).toBeCloseTo(SEAT.at[1]);
  });
});
