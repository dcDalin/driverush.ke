import { afterEach, describe, expect, it } from "vitest";

import {
  beside,
  type CameraPose,
  chase,
  direct,
  directorFrame,
  drift,
  establish,
  filming,
  GLIDE,
  hero,
  lead,
  onTable,
  pushIn,
  resetDirector,
  reveal,
  roundabout,
  type Scene,
  showcase,
} from "./director";

const scene: Scene = {
  aspect: 4 / 3,
  car: { x: 0, z: 40, heading: 0 },
  centre: { x: 9, z: -44 },
};
const seat: CameraPose = { at: [0, 120, 160], aim: [0, 0, 20], fov: 32 };
const box = { x0: -20, x1: 20, z0: -20, z1: 20 };

/** Runs the director for `seconds` in frames of 1/60 s; the last frame. */
function run(seconds: number, calm = false) {
  let out = directorFrame(scene, seat, 0, calm);
  for (let t = 0; t < seconds; t += 1 / 60) {
    out = directorFrame(scene, seat, 1 / 60, calm);
  }
  return out;
}

afterEach(() => resetDirector());

describe("the lessons' camera director", () => {
  it("leaves the seat's view alone with no shot", () => {
    expect(run(1)).toBeNull();
  });

  it("glides into a shot, never cuts to it", () => {
    direct(chase());
    const first = directorFrame(scene, seat, 1 / 60, false)!;
    // A frame in, it is still nearly where the seat's camera was.
    expect(Math.abs(first.pose.at[1] - seat.at[1])).toBeLessThan(5);
    const settled = run(GLIDE + 0.2)!;
    expect(settled.pose).toEqual(chase().move(scene, 0));
  });

  it("glides back to the seat when the shot is let go, then hands it back", () => {
    direct(lead());
    run(GLIDE + 0.2);
    direct(null);
    expect(directorFrame(scene, seat, 1 / 60, false)).not.toBeNull();
    expect(run(GLIDE + 0.2)).toBeNull();
  });

  it("plays a shot's sequel when it ends: the car's turn, then the next", () => {
    direct(showcase(drift(box)));
    run(1);
    expect(filming()).toBe("showcase");
    run(5);
    expect(filming()).toBe("drift");
    direct(hero());
    run(4.5);
    expect(filming()).toBeNull();
  });

  it("stands aside when less motion is asked for", () => {
    direct(establish(box));
    expect(run(1, true)).toBeNull();
  });

  it("frames what each shot is about, from above the table", () => {
    const shots = [
      establish(box),
      drift(box),
      showcase(),
      chase(),
      beside(),
      lead(),
      roundabout(),
      hero(),
      reveal([
        { x: -30, z: 10 },
        { x: 40, z: -60 },
      ]),
      pushIn({ x: 10, z: 10 }),
    ];
    for (const shot of shots) {
      for (const t of [0, 0.5, 2, 6]) {
        const pose = shot.move(scene, t);
        // Above the board, under the classroom's ceiling.
        expect(pose.at[1], `${shot.name} at ${t}s`).toBeGreaterThan(1.5);
        expect(pose.at[1], `${shot.name} at ${t}s`).toBeLessThan(260);
        expect(pose.fov).toBeGreaterThan(20);
        expect(pose.fov).toBeLessThan(60);
        for (const v of [...pose.at, ...pose.aim]) {
          expect(Number.isFinite(v)).toBe(true);
        }
      }
    }
  });

  it("turns once round the car and ends on the learner's side of it", () => {
    const shot = showcase();
    const start = shot.move(scene, 0);
    const end = shot.move(scene, shot.length!);
    expect(start.at[2]).toBeGreaterThan(scene.car.z);
    expect(end.at[0]).toBeCloseTo(start.at[0], 3);
    expect(end.at[2]).toBeCloseTo(start.at[2], 3);
    expect(start.aim[0]).toBe(scene.car.x);
  });

  it("never stands a low camera beyond the table's rim, where routes end", () => {
    // Every road's end on the board, facing off it, as a route ends there.
    const ends = [
      { x: -57, z: 0, heading: -Math.PI / 2 },
      { x: 0, z: 62, heading: Math.PI },
      { x: 0, z: -149, heading: 0 },
      { x: 76, z: 30, heading: Math.PI / 2 },
    ];
    for (const car of ends) {
      const at = { ...scene, car };
      for (const shot of [hero(), lead(), beside()]) {
        for (const t of [0, 1, 2, 3.9]) {
          const pose = shot.move(at, t);
          if (pose.at[1] < 6) {
            expect(
              onTable(pose.at),
              `${shot.name} at ${JSON.stringify(car)}`,
            ).toBe(true);
          }
        }
      }
    }
  });

  it("films the car home from in front of it, low", () => {
    const pose = hero().move(scene, 2);
    // Heading 0 is north (-z): in front is further north.
    expect(pose.at[2]).toBeLessThan(scene.car.z);
    expect(pose.at[1]).toBeLessThan(4);
  });
});
