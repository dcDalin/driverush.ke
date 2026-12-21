import { describe, expect, it } from "vitest";

import { easeCamera, sameCamera } from "./board-view";
import { behind, groundAt, keeping, rigFor, TILT, wrapTurn } from "./camera-3d";

const cam = { x: 10, z: -20, w: 80, h: 80 };
const angles = [0, TILT, 1.12];
const turns = [0, 0.7, Math.PI / 2, -2.5, Math.PI];

describe("the 3D camera", () => {
  it("looks at the middle of its box, at any angle and turn", () => {
    for (const tilt of angles) {
      for (const turn of turns) {
        const mid = groundAt({ ...cam, tilt, turn }, 1.5, 0.5, 0.5);
        expect(mid.x).toBeCloseTo(10);
        expect(mid.z).toBeCloseTo(-20);
      }
    }
    expect(rigFor({ ...cam, tilt: TILT }, 1).position[2]).toBeGreaterThan(
      cam.z,
    );
  });

  it("shows the box's height down the screen when it looks straight down", () => {
    const flat = { ...cam, tilt: 0 };
    const top = groundAt(flat, 1, 0.5, 0);
    const bottom = groundAt(flat, 1, 0.5, 1);
    expect(bottom.z - top.z).toBeCloseTo(80);
    const left = groundAt(flat, 2, 0, 0.5);
    expect(left.x).toBeCloseTo(10 - 80);
  });

  it("keeps a board point under the finger as it pans and zooms", () => {
    for (const tilt of angles) {
      for (const turn of turns) {
        const start = { ...cam, tilt, turn };
        const at = { x: 30, z: 5 };
        // Wider and turned, the view would leave the board: it is held on it.
        for (const scale of turn === 0 ? [1, 0.5, 2] : [1, 0.5]) {
          const next = keeping(start, at, 0.3, 0.7, 1.4, scale);
          const under = groundAt(next, 1.4, 0.3, 0.7);
          expect(under.x).toBeCloseTo(30);
          expect(under.z).toBeCloseTo(5);
        }
      }
    }
  });

  it("puts the board's north at the top until it is turned", () => {
    const top = groundAt(cam, 1, 0.5, 0.2);
    const bottom = groundAt(cam, 1, 0.5, 0.8);
    expect(top.z).toBeLessThan(bottom.z);
    // Turned to face east, east is up the screen and south to the right.
    const east = { ...cam, turn: Math.PI / 2 };
    expect(groundAt(east, 1, 0.5, 0.2).x).toBeGreaterThan(
      groundAt(east, 1, 0.5, 0.8).x,
    );
    expect(groundAt(east, 1, 0.8, 0.5).z).toBeGreaterThan(cam.z);
  });

  it("rides behind a car, the road ahead of it up the screen", () => {
    const car = { x: 0, z: 0, heading: Math.PI / 2 };
    const view = behind(car, 30, 1.1);
    expect(view).toMatchObject({ turn: Math.PI / 2, chase: true, tilt: 1.1 });
    expect(view.x).toBeGreaterThan(0);
    // The car sits below the middle of the screen.
    const ahead = groundAt(view, 1, 0.5, 0.5);
    expect(ahead.x).toBeGreaterThan(car.x);
  });

  it("turns the short way round", () => {
    expect(wrapTurn(Math.PI * 1.5)).toBeCloseTo(-Math.PI / 2);
    const from = { ...cam, turn: 3 };
    const to = { ...cam, turn: -3 };
    const half = easeCamera(from, to, 0.5);
    expect(Math.abs(half.turn ?? 0)).toBeGreaterThan(3);
    expect(sameCamera(from, { ...from, turn: 3 + Math.PI * 2 - 6.2832 })).toBe(
      true,
    );
    expect(sameCamera(from, { ...from, tilt: 0 })).toBe(false);
  });
});
