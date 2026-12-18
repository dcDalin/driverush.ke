/**
 * `/tools/world-assets`: every Sketchfab model the theory scenes can use
 * (`MODEL_FILES`, `npm run build:lesson-world`), each turning on its own
 * stand at its real size, with its file size and credit, for the owner to
 * look over before a model goes into a scene.
 *
 * Internal: noindex, outside the tools layout.
 */
import { Clone, OrbitControls } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";

import {
  MODEL_FILES,
  VEGETATION,
} from "~/components/lesson/world3d/world-assets.gen";
import { useAnyModel } from "~/lib/three/use-model";

import type { Route } from "./+types/world-assets";

export function meta(_: Route.MetaArgs) {
  return [
    { title: "3D models | Tools" },
    { name: "robots", content: "noindex" },
  ];
}

export default function WorldAssets() {
  const models = [
    ...Object.entries(MODEL_FILES).map(([name, m]) => ({
      name,
      ...m,
      only: undefined as string | undefined,
    })),
    ...Object.entries(VEGETATION?.trees ?? {}).map(([name, t]) => ({
      name,
      src: VEGETATION!.src,
      height: t.height,
      length: undefined,
      credit: VEGETATION!.credit,
      only: name,
    })),
  ];
  return (
    <main className="mx-auto max-w-6xl space-y-4 p-4">
      <h1 className="text-xl font-semibold">Theory scenes: 3D models</h1>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {models.map(({ name, ...m }) => (
          <figure
            key={name}
            className="overflow-hidden rounded-soft border border-line bg-surface"
          >
            <div className="aspect-[4/3] bg-gradient-to-b from-[#9cc3e6] to-[#e9e2cf]">
              <Canvas camera={{ fov: 30, position: [6, 3.5, 6] }} shadows>
                <hemisphereLight args={["#cfe3ff", "#6b5a40", 1.2]} />
                <directionalLight
                  position={[5, 8, 3]}
                  intensity={2.4}
                  castShadow
                />
                <React.Suspense fallback={null}>
                  <Model
                    src={m.src}
                    height={m.height}
                    length={m.length}
                    only={"only" in m ? (m.only as string) : undefined}
                  />
                </React.Suspense>
                <OrbitControls autoRotate autoRotateSpeed={1.2} />
              </Canvas>
            </div>
            <figcaption className="space-y-1 p-3 text-sm">
              <p className="font-semibold">{name}</p>
              <p className="text-muted-foreground">{m.credit}</p>
              <FileSize src={m.src} />
            </figcaption>
          </figure>
        ))}
      </div>
    </main>
  );
}

/** A model stood on the ground at its real size, the camera's target at its middle. */
function Model({
  src,
  height,
  length,
  only,
}: {
  src: string;
  height?: number;
  length?: number;
  /** One node of a shared file (a tree of the vegetation pack). */
  only?: string;
}) {
  const gltf = useAnyModel(src);
  // The part to show: the whole file, or one tree of the pack. drei's
  // <Clone> copies it (skinned people too) and shares the cached geometry.
  const part = React.useMemo(
    () =>
      only ? (gltf.scene.getObjectByName(only) ?? gltf.scene) : gltf.scene,
    [gltf, only],
  );
  // How to stand it: measured on a throwaway copy, as posed (a skinned mesh
  // is measured as posed, not as bound).
  const stand = React.useMemo(() => {
    const copy = cloneSkinned(part);
    copy.position.set(0, 0, 0);
    copy.updateMatrixWorld(true);
    const box = new THREE.Box3();
    copy.traverse((n) => {
      const mesh = n as THREE.SkinnedMesh;
      if (!mesh.isMesh) return;
      let local: THREE.Box3;
      if (mesh.isSkinnedMesh) {
        mesh.computeBoundingBox();
        local = mesh.boundingBox!.clone();
      } else {
        mesh.geometry.computeBoundingBox();
        local = mesh.geometry.boundingBox!.clone();
      }
      box.union(local.applyMatrix4(mesh.matrixWorld));
    });
    const size = box.getSize(new THREE.Vector3());
    const centre = box.getCenter(new THREE.Vector3());
    const scale = height
      ? height / size.y
      : (length ?? 2) / Math.max(size.x, size.z);
    // Every model the same size on screen: the stand scales to fit.
    const fit = 3 / Math.max(size.x, size.y, size.z) / scale;
    return {
      scale,
      fit,
      offset: [-centre.x, -box.min.y, -centre.z] as [number, number, number],
    };
  }, [part, height, length]);
  return (
    <group position-y={-1} scale={stand.fit}>
      <group scale={stand.scale}>
        <Clone object={part} position={stand.offset} castShadow />
      </group>
    </group>
  );
}

function FileSize({ src }: { src: string }) {
  const [kb, setKb] = React.useState<number | null>(null);
  React.useEffect(() => {
    void fetch(src, { method: "HEAD" }).then((r) =>
      setKb(Math.round(Number(r.headers.get("content-length") ?? 0) / 1024)),
    );
  }, [src]);
  return (
    <p className="text-muted-foreground tabular-nums">
      {kb === null ? "…" : `${kb} KB`}
    </p>
  );
}
