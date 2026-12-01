/**
 * `/tools/model-top?src=<a .glb>`: one 3D model alone, seen from straight
 * above on a clear background, for `scripts/build-lesson-props.mjs` to
 * photograph: the people, trees and buildings of the theory lessons'
 * scenes. `&turn=<degrees>` turns it about its upright; `&clip=<name>` and
 * `&at=<seconds>` hold it in a pose of one of its animations (a person
 * mid-stride); `&fill=<0 to 1>` is how much of the picture it takes;
 * `&tilt=<degrees>` lowers the camera from straight above (90) towards the
 * side, for things that never turn in a scene (a tree, a person walking
 * one way).
 *
 * The camera has no perspective, so nothing leans: a building is its roof,
 * a tree its crown. Light comes from the top left, as in the car pictures.
 *
 * Internal: noindex, outside the tools layout so nothing else is in the shot.
 */
import { Canvas, useLoader, useThree } from "@react-three/fiber";
import * as React from "react";
import { useSearchParams } from "react-router";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

import type { Route } from "./+types/model-top";

export function meta(_: Route.MetaArgs) {
  return [
    { title: "Model from above · DriveRush Tools" },
    { name: "robots", content: "noindex,nofollow" },
  ];
}

/** Keep in step with SIZE in `scripts/build-lesson-props.mjs`. */
const SIZE = 640;

function Model({
  src,
  turn,
  clip,
  at,
  fill,
  tilt,
}: {
  src: string;
  turn: number;
  clip: string | null;
  at: number;
  fill: number;
  tilt: number;
}) {
  const gltf = useLoader(GLTFLoader, src);
  const camera = useThree((s) => s.camera) as THREE.OrthographicCamera;
  const invalidate = useThree((s) => s.invalidate);

  React.useLayoutEffect(() => {
    const scene = gltf.scene;
    scene.rotation.set(0, (turn * Math.PI) / 180, 0);
    scene.position.set(0, 0, 0);
    if (clip) {
      const found = gltf.animations.find((a) => a.name === clip);
      if (found) {
        const mixer = new THREE.AnimationMixer(scene);
        mixer.clipAction(found).play();
        mixer.setTime(at);
      }
    }
    scene.updateMatrixWorld(true);
    // Skinned people are measured as posed, not as modelled.
    const box = new THREE.Box3();
    scene.traverse((node) => {
      const mesh = node as THREE.SkinnedMesh;
      if (!mesh.isMesh) return;
      if (mesh.isSkinnedMesh) {
        mesh.computeBoundingBox();
        box.union(mesh.boundingBox!.clone().applyMatrix4(mesh.matrixWorld));
      } else {
        box.expandByObject(mesh);
      }
    });
    const centre = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    scene.position.set(-centre.x, -box.min.y, -centre.z);
    // Looked at from `tilt` above the ground, towards the top of the
    // picture; straight down at 90.
    const t = (Math.min(90, Math.max(20, tilt)) * Math.PI) / 180;
    const mid = size.y / 2;
    camera.position.set(0, mid + Math.sin(t) * 50, Math.cos(t) * 50);
    camera.up.set(0, tilt >= 89.5 ? 0 : 1, tilt >= 89.5 ? -1 : 0);
    camera.lookAt(0, mid, 0);
    // The camera's frame is 2 units wide at zoom 1; a tilted view also
    // shows the model's height.
    const tall = size.y * Math.cos(t) + size.z * Math.sin(t);
    camera.zoom = (2 * fill) / Math.max(size.x, tall, 0.001);
    camera.updateProjectionMatrix();
    invalidate();
  }, [gltf, turn, clip, at, fill, tilt, camera, invalidate]);

  return <primitive object={gltf.scene} />;
}

export default function ModelTop() {
  const [params] = useSearchParams();
  const src = params.get("src");
  const number = (name: string, fallback: number) => {
    const n = Number(params.get(name));
    return params.has(name) && Number.isFinite(n) ? n : fallback;
  };
  // Only a file of ours: never a model from somewhere else.
  const ours = src && src.startsWith("/") && !src.startsWith("//");

  return (
    <>
      <style>{`html, body { background: transparent !important; margin: 0; }`}</style>
      <div style={{ width: SIZE, height: SIZE }}>
        {ours ? (
          <Canvas
            orthographic
            frameloop="demand"
            dpr={2}
            gl={{ alpha: true, antialias: true, preserveDrawingBuffer: true }}
            camera={{
              position: [0, 50, 0],
              up: [0, 0, -1],
              left: -1,
              right: 1,
              top: 1,
              bottom: -1,
              near: 0.1,
              far: 200,
            }}
            onCreated={({ camera }) => camera.lookAt(0, 0, 0)}
          >
            <ambientLight intensity={1.5} />
            <hemisphereLight args={["#ffffff", "#8a8f99", 0.9]} />
            <directionalLight position={[-6, 12, -5]} intensity={2.1} />
            {/* From the camera's side, so what faces it is never in the dark. */}
            <directionalLight position={[4, 9, 10]} intensity={1.5} />
            <React.Suspense fallback={null}>
              <Model
                src={src}
                turn={number("turn", 0)}
                clip={params.get("clip")}
                at={number("at", 0)}
                fill={Math.min(0.95, Math.max(0.1, number("fill", 0.8)))}
                tilt={number("tilt", 90)}
              />
            </React.Suspense>
          </Canvas>
        ) : null}
      </div>
    </>
  );
}
