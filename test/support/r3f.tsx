/**
 * The R3F test kit (`*.r3f.test.tsx`, Vitest project `three`): mounts a
 * scene with `@react-three/test-renderer` in Node, with no WebGL and no
 * browser, so a component's scene graph, events and frames can be checked.
 *
 *  - `renderScene(<Thing />)` mounts it inside a Canvas-like root and waits
 *    for its Suspense to settle.
 *  - `step(renderer, frames, dt)` runs `useFrame` (and so physics, which is
 *    stepped from a frame) exactly `frames` times.
 *  - `modelFixture` / `textureFixture` stand in for files: Node cannot decode
 *    a GLB's pictures, so tests mock `useModel` / `useSturdyTexture` with
 *    these (see `mockThreeFiles`).
 */
import type { ReactThreeTest } from "@react-three/test-renderer";
import ReactThreeTestRenderer from "@react-three/test-renderer";
import * as React from "react";
import * as THREE from "three";

export type Renderer = ReactThreeTest.Renderer;
export type TestInstance = ReactThreeTest.ReactThreeTestInstance;

export async function renderScene(
  element: React.ReactNode,
  options: Parameters<typeof ReactThreeTestRenderer.create>[1] = {},
): Promise<Renderer> {
  const renderer = await ReactThreeTestRenderer.create(
    <React.Suspense fallback={null}>{element}</React.Suspense>,
    options,
  );
  // Let any Suspense resolve (fixtures resolve at once).
  await ReactThreeTestRenderer.act(async () => {
    await Promise.resolve();
  });
  return renderer;
}

/**
 * Waits, in real time, until `ready()` holds: for what loads asynchronously
 * even in a test (Rapier compiles its WebAssembly before `<Physics>` mounts).
 */
export async function settle(
  ready: () => boolean,
  timeoutMs = 5000,
): Promise<void> {
  const until = Date.now() + timeoutMs;
  while (!ready()) {
    if (Date.now() > until) throw new Error("settle: timed out");
    await ReactThreeTestRenderer.act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
  }
}

export async function step(
  renderer: Renderer,
  frames: number,
  dt = 1 / 60,
): Promise<void> {
  await ReactThreeTestRenderer.act(async () => {
    await renderer.advanceFrames(frames, dt);
  });
}

/** Every THREE object under a root (meshes, groups, lights, cameras). */
export function objectsIn(root: THREE.Object3D): THREE.Object3D[] {
  const all: THREE.Object3D[] = [];
  root.traverse((o) => all.push(o));
  return all;
}

export function meshesIn(root: THREE.Object3D): THREE.Mesh[] {
  return objectsIn(root).filter(
    (o): o is THREE.Mesh => (o as THREE.Mesh).isMesh,
  );
}

/** The scene the renderer drew into (the root's parent chain top). */
export function sceneOf(renderer: Renderer): THREE.Scene {
  return renderer.scene.instance as THREE.Scene;
}

/**
 * A stand-in model: a scene with the named nodes a real model has (each a
 * small box mesh, or a group), so code that finds `nodes.paint` or the
 * wheels runs against it.
 */
export function modelFixture(
  names: Record<string, "Mesh" | "Group" | "Object3D"> = {},
) {
  const scene = new THREE.Group();
  scene.name = "Scene";
  const nodes: Record<string, THREE.Object3D> = { Scene: scene };
  const materials: Record<string, THREE.Material> = {};
  for (const [name, kind] of Object.entries(names)) {
    let node: THREE.Object3D;
    if (kind === "Mesh") {
      const material = new THREE.MeshStandardMaterial({ name });
      materials[name] = material;
      node = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
    } else if (kind === "Group") {
      node = new THREE.Group();
      node.add(
        new THREE.Mesh(
          new THREE.BoxGeometry(0.5, 0.5, 0.5),
          new THREE.MeshStandardMaterial(),
        ),
      );
    } else {
      node = new THREE.Object3D();
    }
    node.name = name;
    nodes[name] = node;
    scene.add(node);
  }
  return {
    scene,
    scenes: [scene],
    animations: [] as THREE.AnimationClip[],
    cameras: [] as THREE.Camera[],
    asset: {},
    parser: null,
    userData: {},
    nodes,
    materials,
  };
}

/** A stand-in picture: a 4×4 texture of one colour. */
export function textureFixture(): THREE.Texture {
  const texture = new THREE.DataTexture(
    new Uint8Array(4 * 4 * 4).fill(200),
    4,
    4,
  );
  texture.needsUpdate = true;
  return texture;
}
