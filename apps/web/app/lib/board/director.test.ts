import { afterEach, describe, expect, it } from "vitest";

import {
  beside,
  type CameraPose,
  chase,
  coverPose,
  direct,
  directorFrame,
  drift,
  establish,
  filming,
  GLIDE,
  hero,
  lead,
  onShotEnd,
  onTable,
  pushIn,
  resetDirector,
  reveal,
  roundabout,
  type Scene,
  showcase,
  still,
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

  it("says once when a shot with a length has played, then its sequel's", () => {
    const heard: string[] = [];
    const stop = onShotEnd((name) => heard.push(name));
    direct(reveal([{ x: 0, z: 0 }], { length: 1, then: drift(box) }));
    run(0.5);
    expect(heard).toEqual([]);
    run(2);
    expect(heard).toEqual(["reveal"]);
    // The drift has no length: it never ends by itself.
    run(5);
    expect(heard).toEqual(["reveal"]);
    stop();
  });

  it("ends a look at once when less motion is asked for", () => {
    const heard: string[] = [];
    const stop = onShotEnd((name) => heard.push(name));
    direct(establish(box));
    expect(run(0.1, true)).toBeNull();
    expect(heard).toEqual(["establish"]);
    expect(filming()).toBe("drift");
    stop();
  });
});

describe("the board's cover (the site's picture of the board)", () => {
  // The saloon on ring lane 2 at the bottom, going round clockwise: as
  // `board-cover-scene.tsx` stands it.
  const car = { x: 0, z: 15, heading: Math.PI * 1.5 };

  it("stands low beside the car, a few metres off, in front of its middle", () => {
    const pose = coverPose(car);
    const off = Math.hypot(pose.at[0] - car.x, pose.at[2] - car.z);
    expect(off).toBeCloseTo(8, 5);
    expect(pose.at[1]).toBeGreaterThan(1.5);
    expect(pose.at[1]).toBeLessThan(4);
    expect(onTable(pose.at)).toBe(true);
  });

  it("looks between the car and the island, so both are in the picture", () => {
    const { aim } = coverPose(car);
    // Half way from the car to the roundabout's middle (0, 0).
    expect(aim[0]).toBeCloseTo(car.x * 0.5, 5);
    expect(aim[2]).toBeCloseTo(car.z * 0.5, 5);
    expect(coverPose(car, { aim: 0 }).aim[2]).toBeCloseTo(car.z, 5);
  });

  it("is a still: on its first frame, held, never ending by itself", () => {
    const heard: string[] = [];
    const stop = onShotEnd((name) => heard.push(name));
    const pose = coverPose(car);
    direct(still(pose));
    expect(directorFrame(scene, seat, 1 / 60, false)?.pose).toEqual(pose);
    expect(run(10)?.pose).toEqual(pose);
    expect(heard).toEqual([]);
    expect(filming()).toBe("still");
    stop();
  });
});
