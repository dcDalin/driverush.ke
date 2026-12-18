/**
 * The free models a scene stands up (`MODEL_FILES`, `VEGETATION`): a tree
 * from the shared vegetation file (one download for every tree and shrub),
 * the acacia, the zebu walking its track, and the boda's motorbike. Each is
 * sized to real life here, whatever size its file is.
 *
 * The loaded model is shared (`useAnyModel`'s cache): a tree is a drei
 * `<Clone>` of it (its geometry and materials shared, nothing copied), the
 * zebu a skinned copy (`SkeletonUtils.clone`) walked by drei's
 * `useAnimations`.
 */
import { Clone, useAnimations } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as React from "react";
import type * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";

import type { BoardTier } from "~/lib/board/quality";
import type { Track } from "~/lib/lesson/sim/track";
import { useAnyModel } from "~/lib/three/use-model";

import { type Clock, SceneMetre } from "./actors";
import { fitOf } from "./fit";
import { stillData } from "./overlap-watch";
import { emptyPose, poseAt } from "./sample";
import { MODEL_FILES, VEGETATION } from "./world-assets.gen";

export type TreeName = keyof NonNullable<typeof VEGETATION>["trees"] | "acacia";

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
  const gltf = useAnyModel(src);
  const part = React.useMemo(
    () => (node ? gltf.scene.getObjectByName(node) : null) ?? gltf.scene,
    [gltf, node],
  );
  const fit = React.useMemo(() => fitOf(part, { height }), [part, height]);
  // A bush or a hedge is wide at the ground (its whole footprint, about its
  // middle); a tree only at its trunk.
  const wide = node === "bush" || node === "fence";
  return (
    <group
      position={[x, y, z]}
      rotation={[0, turn, 0]}
      userData={
        wide
          ? stillData(node, { hl: fit.deep / 2, hw: fit.across / 2 })
          : stillData(node ?? "acacia", { r: 0.3 })
      }
    >
      <group scale={fit.scale}>
        <Clone
          object={part}
          position={fit.offset}
          castShadow={tier === "high"}
          receiveShadow={false}
        />
      </group>
    </group>
  );
}

/** A zebu walking its track (its walk clip while it moves). */
export function Zebu({ track, clock }: { track: Track; clock: Clock }) {
  const spec = MODEL_FILES.zebu;
  const gltf = useAnyModel(spec!.src);
  // A skinned model's copy needs its own skeleton.
  const model = React.useMemo(() => cloneSkinned(gltf.scene), [gltf]);
  const fit = React.useMemo(
    () => fitOf(model, { length: spec!.length ?? 2.3 }),
    [model, spec],
  );
  const holder = React.useRef<THREE.Group>(null!);
  const { actions } = useAnimations(gltf.animations, holder);
  const walk = actions.walk ?? null;
  React.useEffect(() => {
    walk?.play();
    return () => {
      walk?.stop();
    };
  }, [walk]);
  const scratch = React.useRef(emptyPose());
  const metre = React.useContext(SceneMetre);
  const last = React.useRef({ x: 0, z: 0, seen: false });
  useFrame((_, delta) => {
    const p = poseAt(track, undefined, clock.now(), scratch.current, metre);
    const g = holder.current;
    g.visible = p.opacity > 0.5;
    g.position.set(p.x, 0, p.z);
    g.rotation.y = -p.heading;
    const was = last.current;
    // Its legs keep time with how fast it is seen to move (slow motion too).
    const speed =
      was.seen && delta > 0 ? Math.hypot(p.x - was.x, p.z - was.z) / delta : 0;
    if (walk) walk.timeScale = Math.min(1.6, speed / 1.1);
    was.x = p.x;
    was.z = p.z;
    was.seen = true;
  });
  return (
    <group ref={holder}>
      {/* Its body along +x, nose first (turned once, here). */}
      <group rotation-y={fit.along === "z" ? Math.PI / 2 : 0} scale={fit.scale}>
        <primitive object={model} position={fit.offset} />
      </group>
    </group>
  );
}

/**
 * The boda's motorbike, its length along −z (the board cars' way), wheels
 * on the road. Nothing until the model is built (`MODEL_FILES.boda`).
 */
export function BodaBike({ tier }: { tier: BoardTier }) {
  const spec = MODEL_FILES.boda;
  if (!spec) return null;
  return <BodaBikeFrom src={spec.src} length={spec.length ?? 2} tier={tier} />;
}

function BodaBikeFrom({
  src,
  length,
  tier,
}: {
  src: string;
  length: number;
  tier: BoardTier;
}) {
  const gltf = useAnyModel(src);
  const fit = React.useMemo(
    () => fitOf(gltf.scene, { length }),
    [gltf, length],
  );
  return (
    <group rotation-y={fit.along === "x" ? Math.PI / 2 : 0} scale={fit.scale}>
      <Clone
        object={gltf.scene}
        position={fit.offset}
        castShadow={tier === "high"}
        receiveShadow={false}
      />
    </group>
  );
}
