/**
 * The chart's signs on the labs' roads (`chart-sign.tsx`): a face cut from
 * the chart on one post or two, one face material per sign however many
 * copies, the verge it stands on, and its name when tapped.
 */
import * as THREE from "three";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  renderScene,
  type TestInstance,
  textureFixture,
} from "../../../../test/support/r3f";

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
  useSturdyTexture: (url: string) => pictureOf(url),
}));
const playVoice = vi.fn();
vi.mock(import("~/lib/sounds"), async (original) => ({
  ...(await original()),
  playVoice: (src: string | null | undefined) => playVoice(src),
  warmVoice: () => {},
}));
// No page in a test: the caption's words (drei's Html) stand in as nothing.
vi.mock("@react-three/drei", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  Html: () => null,
}));
// Outside a lesson a sign may speak (`useMaySpeak`); tested there.

const { ChartSign, RoadSigns, faceHeight, inSight } =
  await import("./chart-sign");
const { LAB_SIGNS } = await import("./lab-signs.gen");

const named = (root: TestInstance, name: string) =>
  root.findAll((n) => (n.instance as THREE.Object3D).name === name);
const mesh = (n: TestInstance) => n.instance as THREE.Mesh;

beforeEach(() => playVoice.mockClear());

describe("a chart sign", () => {
  it("is the chart's face on one post, as tall as its picture says", async () => {
    const r = await renderScene(
      <ChartSign slug="speed-limit" position={[0, 0, 0]} tier="low" />,
    );
    expect(named(r.scene, "post")).toHaveLength(1);
    const [face] = named(r.scene, "face");
    const material = mesh(face!).material as THREE.MeshStandardMaterial;
    expect(material.map).toBe(pictureOf(LAB_SIGNS["speed-limit"].src));
    // A round sign: as tall as it is wide.
    expect(faceHeight("speed-limit", 0.9)).toBeCloseTo(0.9);
    expect(mesh(face!).scale.y).toBeCloseTo(0.9);
  });

  it("stands a wide board on two posts", async () => {
    const r = await renderScene(
      <ChartSign
        slug="route-confirmatory-sign-1-15"
        position={[0, 0, 0]}
        width={2.2}
        tier="low"
      />,
    );
    expect(named(r.scene, "post")).toHaveLength(2);
    expect(faceHeight("route-confirmatory-sign-1-15", 2.2)).toBeLessThan(1.2);
  });

  it("shares one face material between copies of a sign", async () => {
    const r = await renderScene(
      <>
        <ChartSign slug="bus-stop" position={[0, 0, 0]} tier="low" />
        <ChartSign slug="bus-stop" position={[5, 0, 0]} tier="low" />
        <ChartSign slug="speed-limit" position={[9, 0, 0]} tier="low" />
      </>,
    );
    const faces = named(r.scene, "face").map((n) => mesh(n).material);
    expect(faces[0]).toBe(faces[1]);
    expect(faces[2]).not.toBe(faces[0]);
  });

  it("says its name when tapped", async () => {
    const r = await renderScene(
      <ChartSign slug="bus-stop" position={[0, 0, 0]} tier="low" />,
    );
    const face = r.scene.find(
      (n) =>
        (n.instance as THREE.Object3D).name === "face" &&
        typeof n.props.onClick === "function",
    );
    await r.fireEvent(face, "click");
    expect(playVoice).toHaveBeenCalledWith(LAB_SIGNS["bus-stop"].audio);
  });
});

describe("signs by a lab's road", () => {
  it("stand on your verge facing you, or across facing the other way", async () => {
    const r = await renderScene(
      <RoadSigns
        spots={[
          { slug: "speed-limit", x: 10 },
          { slug: "bus-stop", x: 20, side: "across" },
        ]}
        far={28}
        near={35}
        tier="low"
      />,
    );
    const groups = r.scene.children
      .flatMap((n) => [n, ...n.children])
      .map((n) => n.instance as THREE.Object3D)
      .filter((o) => o.children.some((c) => c.name === "face"));
    expect(groups).toHaveLength(2);
    const [yours, across] = groups;
    // Off the tar on each side, turned to its traffic.
    expect(yours!.position.z).toBeLessThan(28);
    expect(across!.position.z).toBeGreaterThan(35);
    expect(yours!.rotation.y).toBeCloseTo(-Math.PI / 2);
    expect(across!.rotation.y).toBeCloseTo(Math.PI / 2);
  });
});

describe("a lab sign's caption", () => {
  // A 50° camera at eye height looking down the road (-z): a plain camera
  // with its projection set, since 3D folders build no cameras with `new X`.
  const camera = new THREE.Camera();
  const top = 0.1 * Math.tan(THREE.MathUtils.degToRad(25));
  camera.projectionMatrix.makePerspective(
    (-top * 16) / 9,
    (top * 16) / 9,
    top,
    -top,
    0.1,
    500,
  );
  camera.position.set(0, 2, 0);
  camera.lookAt(0, 2, -10);
  camera.updateMatrixWorld();

  it("shows once the camera comes up to the sign with it in view", () => {
    expect(inSight(camera, new THREE.Vector3(1, 2.5, -20), 35)).toBe(true);
  });

  it("waits while the sign is far off, behind, or at the picture's edge", () => {
    expect(inSight(camera, new THREE.Vector3(0, 2.5, -60), 35)).toBe(false);
    expect(inSight(camera, new THREE.Vector3(0, 2.5, 10), 35)).toBe(false);
    expect(inSight(camera, new THREE.Vector3(30, 2.5, -10), 35)).toBe(false);
  });

  it("is drawn over a sign that has words, and not over one without", async () => {
    const r = await renderScene(
      <>
        <ChartSign
          slug="bus-stop"
          position={[0, 0, 0]}
          caption="Bus stop"
          tier="low"
        />
        <ChartSign slug="stop" position={[5, 0, 0]} tier="low" />
      </>,
    );
    expect(named(r.scene, "caption")).toHaveLength(1);
    expect(named(r.scene, "face")).toHaveLength(2);
  });
});
