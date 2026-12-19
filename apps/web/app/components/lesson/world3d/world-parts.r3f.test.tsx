/**
 * The scenes' parts as JSX (`docs/3d.md`): what each draws, what every
 * copy shares, what goes when one goes, a riding camera, a tap.
 */
import { useThree } from "@react-three/fiber";
import type * as THREE from "three";
import { describe, expect, it, vi } from "vitest";

import {
  meshesIn,
  renderScene,
  step,
  type TestInstance,
  textureFixture,
} from "../../../../test/support/r3f";

// Node cannot decode the surfaces' pictures: one stand-in per address, kept
// (as the real cache keeps them).
const pictures = new Map<string, THREE.Texture>();
const pictureOf = (url: string) => {
  let t = pictures.get(url);
  if (!t) {
    t = textureFixture();
    pictures.set(url, t);
  }
  return t;
};
vi.mock("@workspace/board-3d/use-sturdy-texture", () => ({
  useSturdyTexture: (url: string | readonly string[]) =>
    typeof url === "string" ? pictureOf(url) : url.map(pictureOf),
}));
// No promotions in a test: the duka keeps its painted name.
vi.mock("./scene-ad", () => ({
  useLessonSceneAd: () => null,
  adPictureOrNone: () =>
    Object.assign(Promise.resolve(null), { status: "fulfilled", value: null }),
}));

const { Building, Cone, StreetLight } = await import("./dukas");
const { SignalPost } = await import("./signal-head");
const { FollowCamera } = await import("./overtake-world");
const { SpotPatch } = await import("./hotspot-3d");

const named = (root: TestInstance, name: string) =>
  root.findAll((n) => (n.instance as THREE.Object3D).name === name);
const object = (n: TestInstance) => n.instance as THREE.Object3D;
const mesh = (n: TestInstance) => n.instance as THREE.Mesh;

describe("a duka", () => {
  it("has its walls, its front, a lean-to on posts and its name board", async () => {
    const r = await renderScene(
      <Building kind="duka" seed={3} position={[0, 0, 0]} tier="low" />,
    );
    expect(named(r.scene, "walls")).toHaveLength(1);
    expect(named(r.scene, "lean-to")).toHaveLength(1);
    expect(named(r.scene, "post")).toHaveLength(3);
    // Two or more bays across its front: doors or shutters.
    const bays =
      named(r.scene, "door").length + named(r.scene, "shutter").length;
    expect(bays).toBeGreaterThanOrEqual(2);
    // The painted board: its own picture.
    const boards = named(r.scene, "board").map(mesh);
    expect(boards).toHaveLength(1);
    expect(
      (boards[0]!.material as THREE.MeshStandardMaterial).map,
    ).toBeTruthy();
    // A house has no lean-to and no board.
    const house = await renderScene(
      <Building kind="house" seed={3} position={[0, 0, 0]} tier="low" />,
    );
    expect(named(house.scene, "lean-to")).toHaveLength(0);
  });

  it("tiles the shared surfaces by the metre, without copying them", async () => {
    const r = await renderScene(
      <>
        <Building kind="duka" seed={1} position={[0, 0, 0]} tier="low" />
        <Building kind="block" seed={2} position={[20, 0, 0]} tier="low" />
      </>,
    );
    const walls = named(r.scene, "walls").map(
      (n) => mesh(n).material as THREE.MeshStandardMaterial,
    );
    expect(walls).toHaveLength(2);
    // One picture of plaster for both buildings.
    expect(walls[0]!.map).toBe(walls[1]!.map);
    // Its texture coordinates are in tiles: a 7 m wall is more than one.
    const uv = mesh(named(r.scene, "walls")[0]!).geometry.attributes.uv!;
    expect(Math.max(...Array.from(uv.array as Float32Array))).toBeGreaterThan(
      1,
    );
  });

  it("frees what it made when it goes, and never what it shares", async () => {
    const r = await renderScene(
      <>
        <Building kind="duka" seed={3} position={[0, 0, 0]} tier="low" />
        <StreetLight position={[0, 0, 5]} tier="low" />
      </>,
    );
    const walls = mesh(named(r.scene, "walls")[0]!);
    const ownMaterial = vi.spyOn(walls.material as THREE.Material, "dispose");
    const ownGeometry = vi.spyOn(walls.geometry, "dispose");
    const board = mesh(named(r.scene, "board")[0]!);
    const ownPicture = vi.spyOn(
      (board.material as THREE.MeshStandardMaterial).map!,
      "dispose",
    );
    const plaster = (walls.material as THREE.MeshStandardMaterial).map!;
    const sharedPicture = vi.spyOn(plaster, "dispose");
    const pole = mesh(named(r.scene, "pole")[0]!);
    const sharedSteel = vi.spyOn(pole.material as THREE.Material, "dispose");
    const sharedPole = vi.spyOn(pole.geometry, "dispose");
    await r.unmount();
    expect(ownMaterial).toHaveBeenCalled();
    expect(ownGeometry).toHaveBeenCalled();
    expect(ownPicture).toHaveBeenCalled();
    expect(sharedPicture).not.toHaveBeenCalled();
    expect(sharedSteel).not.toHaveBeenCalled();
    expect(sharedPole).not.toHaveBeenCalled();
  });
});

describe("streetlights and cones", () => {
  it("share one geometry and one material between every copy", async () => {
    const r = await renderScene(
      <>
        <StreetLight position={[0, 0, 0]} tier="high" />
        <StreetLight position={[10, 0, 0]} tier="high" />
        <Cone position={[0, 0, 4]} />
        <Cone position={[2, 0, 4]} />
      </>,
    );
    const [a, b] = named(r.scene, "pole").map(mesh);
    expect(a!.material).toBe(b!.material);
    expect(a!.geometry).toBe(b!.geometry);
    expect(a!.castShadow).toBe(true);
    const cones = r.scene.children.slice(2).map((c) => meshesIn(object(c)));
    expect(cones[0]![0]!.geometry).toBe(cones[1]![0]!.geometry);
    expect(cones[0]![0]!.material).toBe(cones[1]![0]!.material);
  });
});

describe("a signal head", () => {
  const clock = { now: () => 0 };
  const lens = (r: Awaited<ReturnType<typeof renderScene>>, lamp: string) =>
    mesh(named(r.scene, `lens-${lamp}`)[0]!)
      .material as THREE.MeshStandardMaterial;

  it("has three lenses, red on top, and lights the ones the light shows", async () => {
    const r = await renderScene(
      <SignalPost
        x={0}
        z={0}
        faces={[0]}
        lamps={["red", "amber"]}
        clock={clock}
        tier="low"
      />,
    );
    await step(r, 1);
    const y = (lamp: string) =>
      object(named(r.scene, `lens-${lamp}`)[0]!).position.y;
    expect(y("red")).toBeGreaterThan(y("amber"));
    expect(y("amber")).toBeGreaterThan(y("green"));
    expect(lens(r, "red").emissiveIntensity).toBeGreaterThan(1);
    expect(lens(r, "amber").emissiveIntensity).toBeGreaterThan(1);
    expect(lens(r, "green").emissiveIntensity).toBe(0);
  });

  it("follows the scene's clock, and gives each head its own lenses", async () => {
    let t = 0;
    const r = await renderScene(
      <SignalPost
        x={0}
        z={0}
        faces={[0, Math.PI]}
        lamps={(at) => (at < 1 ? ["green"] : ["amber"])}
        clock={{ now: () => t }}
        tier="low"
      />,
    );
    await step(r, 1);
    const greens = named(r.scene, "lens-green").map(
      (n) => mesh(n).material as THREE.MeshStandardMaterial,
    );
    expect(greens).toHaveLength(2);
    expect(greens[0]).not.toBe(greens[1]);
    expect(greens[0]!.emissiveIntensity).toBeGreaterThan(1);
    t = 1.5;
    await step(r, 1);
    expect(greens[0]!.emissiveIntensity).toBe(0);
    expect(lens(r, "amber").emissiveIntensity).toBeGreaterThan(1);
  });
});

describe("a camera riding along the road", () => {
  it("sets its whole pose every frame, from the clock", async () => {
    let t = 0;
    const seen: { camera?: THREE.Camera } = {};
    function Grab() {
      seen.camera = useThree((s) => s.camera);
      return null;
    }
    const shot = { box: { x0: 0, x1: 40, z0: 0, z1: 12 }, pitch: 30 };
    const r = await renderScene(
      <>
        <Grab />
        <FollowCamera shot={shot} clock={{ now: () => t }} />
      </>,
    );
    await step(r, 1);
    const camera = seen.camera!;
    const at = camera.position.clone();
    const turn = camera.quaternion.clone();
    // Something else turns and moves it (a director's push): the next frame
    // puts the whole pose back where the ride has it.
    camera.quaternion.set(0, 1, 0, 0);
    camera.position.y += 5;
    await step(r, 1);
    expect(camera.quaternion.angleTo(turn)).toBeLessThan(1e-6);
    expect(camera.position.y).toBeCloseTo(at.y, 6);
    // Time on: it rides along the road (x), its aim the same.
    t = 1;
    await step(r, 1);
    expect(camera.position.x).toBeGreaterThan(at.x);
    expect(camera.position.z).toBeCloseTo(at.z, 6);
    expect(camera.quaternion.angleTo(turn)).toBeLessThan(1e-6);
  });
});

describe("a place to tap", () => {
  it("picks it on a click", async () => {
    const pick = vi.fn();
    const world = {
      metre: 10,
      ground: { metre: 10, width: 100, height: 100, surfaces: [] },
      paint: [],
      standing: [],
      cast: [],
      shot: { box: { x0: 0, x1: 10, z0: 0, z1: 10 } },
      Extras: () => null,
    };
    const r = await renderScene(
      <SpotPatch
        box={{ x: 10, y: 10, w: 20, h: 20 }}
        world={world}
        state="idle"
        onPick={pick}
      />,
    );
    const patch = r.scene.findAll(
      (n) => typeof n.props.onClick === "function",
    )[0]!;
    await r.fireEvent(patch, "click");
    expect(pick).toHaveBeenCalledTimes(1);
  });
});
