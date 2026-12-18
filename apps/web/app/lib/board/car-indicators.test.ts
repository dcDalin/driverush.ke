/**
 * Every vehicle's indicators sit on its own bodywork (`lampSpots`): each
 * ray meets the model, a front lamp is on the nose facing ahead, a rear
 * lamp on the tail facing back, a repeater on its own flank facing out,
 * and the right side mirrors the left. The van's front lamps once landed
 * on its flanks and the lorry's repeater went through a window.
 */
import path from "node:path";

import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { BOARD_CARS } from "@workspace/board-core/cars";
import { MeshoptDecoder } from "meshoptimizer";
import * as THREE from "three";
import { describe, expect, it } from "vitest";

import { lampSpots } from "~/components/lesson/world3d/indicators";

/** A car's meshes as three would hold them, named as in the file. */
async function modelOf(car: string): Promise<THREE.Group> {
  await MeshoptDecoder.ready;
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ "meshopt.decoder": MeshoptDecoder });
  const doc = await io.read(
    path.join(process.cwd(), `public/assets/board/cars/${car}.glb`),
  );
  const model = new THREE.Group();
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const m = new THREE.Matrix4().fromArray(node.getWorldMatrix());
    for (const prim of mesh.listPrimitives()) {
      const at = prim.getAttribute("POSITION");
      if (!at) continue;
      const geometry = new THREE.BufferGeometry();
      // Element by element: a quantized file's raw array is not metres.
      const points: number[] = [];
      for (let i = 0; i < at.getCount(); i++) {
        points.push(...at.getElement(i, []));
      }
      geometry.setAttribute(
        "position",
        new THREE.Float32BufferAttribute(points, 3),
      );
      const indices = prim.getIndices();
      if (indices) geometry.setIndex(Array.from(indices.getArray()!));
      geometry.applyMatrix4(m);
      const part = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
      // Wheels by the name lampSpots skips; the rest as the file names them.
      part.name = /^wheel_/.test(node.getName())
        ? "wheel_part"
        : node.getName();
      model.add(part);
    }
  }
  return model;
}

describe("indicators on every vehicle", () => {
  for (const car of BOARD_CARS) {
    it(`${car.id}: each lamp on its own bodywork, facing out`, async () => {
      const model = await modelOf(car.id);
      const box = new THREE.Box3().setFromObject(model);
      const spots = lampSpots(model, car.id);
      expect(spots).toHaveLength(6);
      const length = box.max.z - box.min.z;
      for (const spot of spots) {
        const what = `${spot.side} ${spot.kind}`;
        expect(spot.felt, what).toBe(true);
        const out = spot.side === "left" ? -1 : 1;
        expect(Math.sign(spot.position.x), what).toBe(out);
        if (spot.kind === "front") {
          expect(spot.position.z, what).toBeLessThan(box.min.z + length * 0.2);
          expect(spot.normal.z, what).toBeLessThan(-0.3);
        } else if (spot.kind === "rear") {
          expect(spot.position.z, what).toBeGreaterThan(
            box.max.z - length * 0.2,
          );
          expect(spot.normal.z, what).toBeGreaterThan(0.3);
        } else {
          expect(spot.normal.x * out, what).toBeGreaterThan(0.5);
        }
      }
      // The right side is the left's mirror.
      for (const left of spots.filter((s) => s.side === "left")) {
        const right = spots.find(
          (s) => s.side === "right" && s.kind === left.kind,
        )!;
        const mirrored = left.position.clone().setX(-left.position.x);
        expect(right.position.distanceTo(mirrored), left.kind).toBeLessThan(
          0.03,
        );
      }
    });
  }
});
