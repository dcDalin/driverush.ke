/**
 * `<BoardCar>`: a school's paint goes on the car already on the table (the
 * same `Object3D`, the same material), a car is never seen plain and then
 * painted, its own materials are freed when it goes and the shared ones are
 * not, and its wheels never turn more than 0.3 of a spoke's repeat a frame.
 */
import { useFrame } from "@react-three/fiber";
import ReactThreeTestRenderer from "@react-three/test-renderer";
import { BoardCar } from "@workspace/board-3d/table/board-car";
import {
  type CarParts,
  rollLimit,
  rollWheels,
} from "@workspace/board-3d/table/car-parts";
import * as React from "react";
import type * as THREE from "three";
import { describe, expect, it, vi } from "vitest";

import {
  modelFixture,
  objectsIn,
  renderScene,
  sceneOf,
  step,
  textureFixture,
} from "../../../../test/support/r3f";

/** Pictures that arrive when the test says so: a slow line, on demand. */
const pictures = new Map<
  string,
  {
    promise: Promise<THREE.Texture>;
    arrive: () => void;
    texture: THREE.Texture;
  }
>();
function picture(url: string) {
  let entry = pictures.get(url);
  if (!entry) {
    const texture = textureFixture();
    texture.name = url;
    let arrive = () => {};
    const promise = new Promise<THREE.Texture>((resolve) => {
      arrive = () => resolve(texture);
    });
    entry = { promise, arrive, texture };
    pictures.set(url, entry);
  }
  return entry;
}

const model = modelFixture({
  paint: "Mesh",
  glass: "Mesh",
  tail: "Mesh",
  wheel_fl: "Group",
  wheel_fr: "Group",
  wheel_rl: "Group",
  wheel_rr: "Group",
});
model.scene.userData.spokes = 5;
model.scene.userData.wheelRadius = 0.3;

vi.mock("@workspace/board-3d/use-any-model", () => ({
  useAnyModel: () => model,
  withMeshopt: () => {},
}));
vi.mock("@workspace/board-3d/use-sturdy-texture", () => ({
  useSturdyTexture: (urls: string | readonly string[]) => {
    const list = typeof urls === "string" ? [urls] : urls;
    const out = list.map((url) => React.use(picture(url).promise));
    return typeof urls === "string" ? out[0] : out;
  },
}));

const act = ReactThreeTestRenderer.act;

function paintMesh(root: THREE.Object3D): THREE.Mesh | null {
  return (
    objectsIn(root).find(
      (o): o is THREE.Mesh => isMesh(o) && o.name === "paint",
    ) ?? null
  );
}

/** R3F's objects and the fixtures may come from two copies of three in Node. */
const isMesh = (o: THREE.Object3D): o is THREE.Mesh =>
  (o as THREE.Mesh).isMesh === true;

/** Is it drawn: it and everything over it visible. */
function drawn(object: THREE.Object3D | null): boolean {
  for (let o = object; o; o = o.parent) if (!o.visible) return false;
  return object !== null;
}

function Car(props: { wrap: string; onShown?: (painted: boolean) => void }) {
  return (
    <BoardCar
      model="car.glb"
      base="#c8102e"
      plate="KDR 254U"
      simple={false}
      wrap={props.wrap}
      onShown={props.onShown}
    />
  );
}

describe("<BoardCar>", () => {
  it("waits out of sight for its paint, then shows painted", async () => {
    const shown = vi.fn();
    const r = await renderScene(<Car wrap="heltz.webp" onShown={shown} />);
    // The paint is on its way: no car on the table, plain or otherwise.
    expect(drawn(paintMesh(sceneOf(r)))).toBe(false);
    await act(async () => picture("heltz.webp").arrive());
    const paint = paintMesh(sceneOf(r));
    expect(drawn(paint)).toBe(true);
    const material = paint!.material as THREE.MeshStandardMaterial;
    expect(material.map).toBe(picture("heltz.webp").texture);
    expect(shown).toHaveBeenLastCalledWith(true);
  });

  it("puts a new school's paint on the same car, never a new one", async () => {
    const r = await renderScene(<Car wrap="a.webp" />);
    await act(async () => picture("a.webp").arrive());
    const before = paintMesh(sceneOf(r))!;
    const material = before.material;
    // As `renderScene` mounted it, so React keeps the same tree.
    await r.update(
      <React.Suspense fallback={null}>
        <Car wrap="b.webp" />
      </React.Suspense>,
    );
    // The new paint is on its way: the car steps out of sight, never shown
    // in the leaving school's paint.
    expect(drawn(before)).toBe(false);
    await act(async () => picture("b.webp").arrive());
    const after = paintMesh(sceneOf(r))!;
    expect(after).toBe(before);
    expect(after.material).toBe(material);
    expect(drawn(after)).toBe(true);
    expect((after.material as THREE.MeshStandardMaterial).map).toBe(
      picture("b.webp").texture,
    );
  });

  it("frees its own materials when it goes, never the shared ones", async () => {
    const r = await renderScene(<Car wrap="c.webp" />);
    await act(async () => picture("c.webp").arrive());
    const paint = paintMesh(sceneOf(r))!;
    const own = paint.material as THREE.MeshStandardMaterial;
    const wrap = picture("c.webp").texture;
    const shape = paint.geometry;
    const glass = objectsIn(sceneOf(r)).find(
      (o): o is THREE.Mesh => isMesh(o) && o.name === "glass",
    )!;
    const blob = objectsIn(sceneOf(r)).find(
      (o): o is THREE.Mesh =>
        isMesh(o) && o.geometry.type === "PlaneGeometry" && o.name === "",
    )!;
    const freed = {
      own: vi.spyOn(own, "dispose"),
      wrap: vi.spyOn(wrap, "dispose"),
      shape: vi.spyOn(shape, "dispose"),
      glass: vi.spyOn(glass.material as THREE.Material, "dispose"),
      blob: vi.spyOn(
        (blob.material as THREE.MeshBasicMaterial).map!,
        "dispose",
      ),
    };
    await r.unmount();
    expect(freed.own).toHaveBeenCalled();
    // The school's paint, the model's shapes, the shared glass and the soft
    // shadow's picture outlive the car.
    expect(freed.wrap).not.toHaveBeenCalled();
    expect(freed.shape).not.toHaveBeenCalled();
    expect(freed.glass).not.toHaveBeenCalled();
    expect(freed.blob).not.toHaveBeenCalled();
    expect(own.map).toBeNull();
  });

  it("never turns a wheel more than 0.3 of its spokes' repeat a frame", async () => {
    const parts = React.createRef<CarParts | null>();
    function Fast() {
      // 300 km/h: far past what a wheel may show turning.
      useFrame((_, dt) => {
        if (parts.current) rollWheels(parts.current, 83 * dt);
      });
      return null;
    }
    picture("d.webp").arrive();
    const r = await renderScene(
      <>
        <BoardCar
          model="car.glb"
          base="#c8102e"
          plate="KDR 254U"
          simple={false}
          wrap="d.webp"
          parts={parts}
        />
        <Fast />
      </>,
    );
    await act(async () => {
      await Promise.resolve();
    });
    const wheels = parts.current!.wheels;
    expect(wheels).toHaveLength(4);
    const most = rollLimit(parts.current!);
    expect(most).toBeCloseTo(((2 * Math.PI) / 5) * 0.3);
    for (let frame = 0; frame < 10; frame += 1) {
      const before = wheels.map((wheel) => wheel.rotation.x);
      await step(r, 1);
      wheels.forEach((wheel, i) => {
        expect(Math.abs(wheel.rotation.x - before[i]!)).toBeLessThanOrEqual(
          most + 1e-9,
        );
      });
    }
  });
});
