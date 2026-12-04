/**
 * The free models a scene stands up (`MODEL_FILES`, `VEGETATION`): a tree
 * from the shared vegetation file (one download for every tree and shrub),
 * the acacia, the zebu walking its track, and the boda's motorbike. Each is
 * sized to real life here, whatever size its file is.
 */
import { useFrame } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";

import type { BoardTier } from "~/lib/board/quality";
import type { Track } from "~/lib/lesson/sim/track";

import { type Clock, SceneMetre, useGltf } from "./actors";
import { markBox, markStill } from "./overlap-watch";
import { emptyPose, poseAt } from "./sample";
import { MODEL_FILES, VEGETATION } from "./world-assets.gen";

export type TreeName = keyof NonNullable<typeof VEGETATION>["trees"] | "acacia";

/** Measures what is drawn, skinned meshes as posed. */
function boxOf(root: THREE.Object3D) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  root.traverse((n) => {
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
  return box;
}

/** Stands `model` on the ground at its middle, `height` tall (or `length` long). */
function standUp(
  model: THREE.Object3D,
  size: { height?: number; length?: number },
  tier: BoardTier,
) {
  const box = boxOf(model);
  const s = box.getSize(new THREE.Vector3());
  const c = box.getCenter(new THREE.Vector3());
  const scale = size.height
    ? size.height / Math.max(s.y, 1e-3)
    : (size.length ?? 1) / Math.max(s.x, s.z, 1e-3);
  model.position.set(-c.x, -box.min.y, -c.z);
  const inner = new THREE.Group();
  inner.add(model);
  inner.scale.setScalar(scale);
  inner.traverse((n) => {
    if ((n as THREE.Mesh).isMesh) {
      n.castShadow = tier === "high";
      n.receiveShadow = false;
    }
  });
  return { group: inner, along: s.x >= s.z ? "x" : "z" };
}

/** One tree or shrub at a spot. */
export function Tree({
  name,
  x,
  z,
  y = 0,
  height,
  turn = 0,
  tier,
}: {
  name: TreeName;
  x: number;
  z: number;
  y?: number;
  /** Metres, instead of the kind's own. */
  height?: number;
  turn?: number;
  tier: BoardTier;
}) {
  const acacia = name === "acacia";
  const src = acacia ? MODEL_FILES.acacia?.src : VEGETATION?.src;
  if (!src) return null;
  return (
    <TreeFrom
      src={src}
      node={acacia ? null : name}
      height={
        height ??
        (acacia
          ? (MODEL_FILES.acacia?.height ?? 7)
          : (VEGETATION?.trees[name]?.height ?? 6))
      }
      x={x}
      y={y}
      z={z}
      turn={turn}
      tier={tier}
    />
  );
}

function TreeFrom({
  src,
  node,
  height,
  x,
  y,
  z,
  turn,
  tier,
}: {
  src: string;
  node: string | null;
  height: number;
  x: number;
  y: number;
  z: number;
  turn: number;
  tier: BoardTier;
}) {
  const gltf = useGltf(src);
  const object = React.useMemo(() => {
    const part = node ? gltf.scene.getObjectByName(node) : gltf.scene;
    const model = (part ?? gltf.scene).clone(true);
    model.position.set(0, 0, 0);
    const group = standUp(model, { height }, tier).group;
    // A bush or a hedge is wide at the ground; a tree only at its trunk.
    if (node === "bush" || node === "fence") markBox(group, node);
    else markStill(group, node ?? "acacia", { r: 0.3 });
    return group;
  }, [gltf, node, height, tier]);
  return (
    <primitive object={object} position={[x, y, z]} rotation={[0, turn, 0]} />
  );
}

/** A zebu walking its track (its walk clip while it moves). */
export function Zebu({ track, clock }: { track: Track; clock: Clock }) {
  const spec = MODEL_FILES.zebu;
  const gltf = useGltf(spec!.src);
  const made = React.useMemo(() => {
    const model = cloneSkinned(gltf.scene);
    const { group, along } = standUp(
      model,
      { length: spec!.length ?? 2.3 },
      "low",
    );
    const holder = new THREE.Group();
    holder.add(group);
    // Its body along +x, nose first (turned once, here).
    if (along === "z") group.rotation.y = Math.PI / 2;
    const mixer = new THREE.AnimationMixer(model);
    const walk = gltf.animations.find((a) => a.name === "walk");
    const action = walk ? mixer.clipAction(walk) : null;
    action?.play();
    return { holder, mixer, action };
  }, [gltf, spec]);
  const scratch = React.useRef(emptyPose());
  const metre = React.useContext(SceneMetre);
  const last = React.useRef<{ x: number; z: number; t: number } | null>(null);
  useFrame(() => {
    const t = clock.now();
    const p = poseAt(track, undefined, t, scratch.current, metre);
    made.holder.visible = p.opacity > 0.5;
    made.holder.position.set(p.x, 0, p.z);
    made.holder.rotation.y = -p.heading;
    const was = last.current;
    const dt = was ? t - was.t : 0;
    const speed = was && dt > 0 ? Math.hypot(p.x - was.x, p.z - was.z) / dt : 0;
    if (made.action) made.action.timeScale = Math.min(1.6, speed / 1.1);
    made.mixer.update(Math.max(0, Math.min(dt, 0.1)));
    last.current = { x: p.x, z: p.z, t };
  });
  return <primitive object={made.holder} />;
}

/**
 * The boda's motorbike, its length along −z (the board cars' way), wheels
 * on the road. `null` until the model is built (`MODEL_FILES.boda`).
 */
export function useBodaBike(tier: BoardTier) {
  const spec = MODEL_FILES.boda;
  const gltf = useGltf(spec?.src ?? MODEL_FILES.barrier?.src ?? "");
  return React.useMemo(() => {
    if (!spec) return null;
    const model = gltf.scene.clone(true);
    const { group, along } = standUp(model, { length: spec.length ?? 2 }, tier);
    const holder = new THREE.Group();
    holder.add(group);
    if (along === "x") group.rotation.y = Math.PI / 2;
    return holder;
  }, [gltf, spec, tier]);
}
