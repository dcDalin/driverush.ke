/**
 * `/tools/iso-shot`: a stage for `scripts/build-lesson-iso.mjs` to take the
 * theory scenes' pictures on. It draws nothing by itself; the script calls
 * `window.isoShot(spec)` once per picture and gets a PNG back: a board car
 * in a paint, or one of Kenney's free models, seen by the scenes' own
 * camera (`app/lib/lesson/iso.ts`: looking down at `PITCH`, no
 * perspective), with its shadow on an invisible ground.
 *
 * The world is in the scenes' own units (`units` = scene units per model
 * unit), and `PX_PER_UNIT` pixels make one unit, so every picture is at
 * one scale and the world's origin (where the thing stands) is the
 * middle of the picture.
 *
 * Internal: noindex, outside the tools layout so nothing else is in the shot.
 */
import * as React from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";

import { carFromGltf } from "~/components/board/car-glb";
import { seatRider } from "~/components/lesson/scene3d/rider-pose";
import { PITCH } from "~/lib/lesson/iso";

import type { Route } from "./+types/iso-shot";

export function meta(_: Route.MetaArgs) {
  return [
    { title: "Scene pictures · DriveRush Tools" },
    { name: "robots", content: "noindex,nofollow" },
  ];
}

/** Keep in step with `scripts/build-lesson-iso.mjs`. */
const SIZE = 1024;

export type IsoShotSpec = {
  /** A `.glb` of ours. */
  src: string;
  /** Paint it as a board car, in this colour. */
  paint?: string;
  /** Scene units per model unit. */
  units: number;
  /** Degrees: 0 is nose (or face) to the right, 90 towards you. */
  heading: number;
  /** Degrees added to the model's own way round so 0 is nose right. */
  nose?: number;
  pitch?: number;
  pxPerUnit: number;
  clip?: string;
  at?: number;
  /** Seat a person as a boda boda's rider (`rider-pose.ts`), to look at it. */
  seat?: boolean;
  /** How dark its shadow is, 0 to 1. */
  shadow?: number;
};

/** A model's box as it stands (a skinned person as posed, not as modelled). */
function boxOf(model: THREE.Object3D) {
  const box = new THREE.Box3();
  model.traverse((node) => {
    const mesh = node as THREE.SkinnedMesh;
    if (!mesh.isMesh) return;
    if (mesh.isSkinnedMesh) {
      mesh.computeBoundingBox();
      box.union(mesh.boundingBox!.clone().applyMatrix4(mesh.matrixWorld));
    } else {
      box.expandByObject(mesh);
    }
  });
  return box;
}

type Loaded = { scene: THREE.Group; animations: THREE.AnimationClip[] };

declare global {
  // A window's own fields can only be added to by merging an interface.
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions
  interface Window {
    isoShot?: (spec: IsoShotSpec) => Promise<string>;
    isoMeasure?: (src: string) => Promise<[number, number, number]>;
  }
}

export default function IsoShot() {
  const host = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
    });
    renderer.setPixelRatio(1);
    renderer.setSize(SIZE, SIZE);
    renderer.setClearColor(0x000000, 0);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.VSMShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.85;
    host.current?.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = pmrem.fromScene(new RoomEnvironment(), 0.035);
    scene.environment = room.texture;
    scene.environmentIntensity = 0.55;

    scene.add(new THREE.HemisphereLight("#e6eeff", "#5d6a45", 0.9));
    // The sun: behind you and to the left, so shadows fall down and to the
    // right of the picture, the same for every heading.
    const sun = new THREE.DirectionalLight("#fff3df", 3);
    sun.position.set(-60, 120, 70);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.radius = 6;
    sun.shadow.blurSamples = 16;
    sun.shadow.bias = -0.0004;
    const reach = 90;
    Object.assign(sun.shadow.camera, {
      left: -reach,
      right: reach,
      top: reach,
      bottom: -reach,
      near: 1,
      far: 400,
    });
    scene.add(sun);
    scene.add(sun.target);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(400, 400),
      new THREE.ShadowMaterial({ opacity: 0.35 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 2000);

    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const cache = new Map<string, Promise<Loaded>>();
    const load = (src: string) => {
      let found = cache.get(src);
      if (!found) {
        found = loader.loadAsync(src) as Promise<Loaded>;
        cache.set(src, found);
      }
      return found;
    };
    const ours = (src: string) => src.startsWith("/") && !src.startsWith("//");

    let current: THREE.Object3D | null = null;

    window.isoMeasure = async (src) => {
      if (!ours(src)) throw new Error("not ours");
      const gltf = await load(src);
      const model = cloneSkinned(gltf.scene);
      model.updateMatrixWorld(true);
      const size = boxOf(model).getSize(new THREE.Vector3());
      return [size.x, size.y, size.z];
    };

    window.isoShot = async (spec) => {
      if (!ours(spec.src)) throw new Error("not ours");
      const gltf = await load(spec.src);
      if (current) scene.remove(current);
      const model = spec.paint
        ? carFromGltf(gltf.scene, {
            paint: new THREE.Color(spec.paint).getHex(),
          })
        : cloneSkinned(gltf.scene);
      const holder = new THREE.Group();
      const inner = new THREE.Group();
      inner.add(model);
      holder.add(inner);
      if (spec.clip) {
        const clip = gltf.animations.find((a) => a.name === spec.clip);
        if (clip) {
          const mixer = new THREE.AnimationMixer(model);
          mixer.clipAction(clip).play();
          mixer.setTime(spec.at ?? 0);
        }
      }
      if (spec.seat) seatRider(model);
      model.traverse((node) => {
        const mesh = node as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          mesh.frustumCulled = false;
        }
      });
      // Turn it to its heading, then stand it on the origin.
      inner.scale.setScalar(spec.units);
      inner.rotation.y = (-(spec.heading + (spec.nose ?? 0)) * Math.PI) / 180;
      holder.updateMatrixWorld(true);
      const box = boxOf(model);
      const centre = box.getCenter(new THREE.Vector3());
      holder.position.set(-centre.x, -box.min.y, -centre.z);
      scene.add(holder);
      current = holder;

      // The scenes' camera: from in front, `pitch` above the ground.
      const pitch = ((spec.pitch ?? PITCH) * Math.PI) / 180;
      const half = SIZE / 2 / spec.pxPerUnit;
      Object.assign(camera, {
        left: -half,
        right: half,
        top: half,
        bottom: -half,
      });
      camera.position.set(0, Math.sin(pitch) * 500, Math.cos(pitch) * 500);
      camera.up.set(0, 1, 0);
      camera.lookAt(0, 0, 0);
      camera.updateProjectionMatrix();
      (ground.material as THREE.ShadowMaterial).opacity = spec.shadow ?? 0.35;

      renderer.render(scene, camera);
      return renderer.domElement.toDataURL("image/png");
    };

    return () => {
      delete window.isoShot;
      delete window.isoMeasure;
      room.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return (
    <>
      <style>{`html, body { background: transparent !important; margin: 0; }`}</style>
      <div ref={host} data-ready="true" />
    </>
  );
}
