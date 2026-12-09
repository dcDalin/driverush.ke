/**
 * Rain for a theory scene, as `extras` on the stage (`SceneStage`):
 *
 *  - `Overcast`: the sun dimmed behind cloud, a grey sky dome, the haze
 *    greyed;
 *  - `WetRoad`: a dark, shiny film over the tar that takes the sky's
 *    reflections, under the paint;
 *  - `RainFall`: streaks falling through the part of the scene in view,
 *    one buffer of lines written in place each frame (cheap on any phone).
 *
 * `Weather` puts the three together for a wet road. Metres.
 */
import { useFrame, useThree } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";

import type { BoardTier } from "~/lib/board/quality";

import { useOvercast } from "./scene-light";

export type Box = { x0: number; x1: number; z0: number; z1: number };

/** The dome's colours, a vertex at a time as a 32 by 16 sphere makes them. */
const DOME_COLOURS = (() => {
  const top = new THREE.Color("#7b858f");
  const low = new THREE.Color("#b7bdc2");
  const c = new THREE.Color();
  const out: number[] = [];
  for (let iy = 0; iy <= 16; iy += 1) {
    const y = Math.cos((iy / 16) * Math.PI);
    const k = Math.min(1, Math.max(0, y * 1.6));
    c.copy(low).lerp(top, k);
    for (let ix = 0; ix <= 32; ix += 1) out.push(c.r, c.g, c.b);
  }
  return new Float32Array(out);
})();

/** The sun behind cloud: dimmer light, a grey sky and haze. */
export function Overcast() {
  // The canvas dims its sun and sky and greys its haze while this is up
  // (`useOvercast`, `world-canvas.tsx`): its own lights, no searching.
  useOvercast();
  const camera = useThree((s) => s.camera);
  const dome = React.useRef<THREE.Mesh>(null!);
  useFrame(() => {
    const far = (camera as THREE.PerspectiveCamera).far ?? 600;
    dome.current.position.copy(camera.position);
    dome.current.scale.setScalar(far * 0.9);
  });
  return (
    <mesh ref={dome} renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[1, 32, 16]}>
        <bufferAttribute attach="attributes-color" args={[DOME_COLOURS, 3]} />
      </sphereGeometry>
      <meshBasicMaterial
        vertexColors
        side={THREE.BackSide}
        fog={false}
        depthWrite={false}
      />
    </mesh>
  );
}

/** A wet road's film over the tar (from `z0` to `z1`, `x0` to `x1`). */
export function WetRoad({ box }: { box: Box }) {
  const w = box.x1 - box.x0;
  const h = box.z1 - box.z0;
  return (
    <mesh
      rotation-x={-Math.PI / 2}
      position={[box.x0 + w / 2, 0.012, box.z0 + h / 2]}
      // Before the paint (also see-through), so the lines stay bright.
      renderOrder={-1}
    >
      <planeGeometry args={[w, h]} />
      <meshStandardMaterial
        color="#151b21"
        roughness={0.14}
        metalness={0.1}
        envMapIntensity={1.6}
        transparent
        opacity={0.5}
        depthWrite={false}
      />
    </mesh>
  );
}

/** Rain falling through `box` (m), up to `height` metres above the road. */
export function RainFall({
  box,
  tier,
  height = 14,
}: {
  box: Box;
  tier: BoardTier;
  height?: number;
}) {
  // Each streak is rewritten every frame: 1500 read as heavy rain at the
  // camera's distance, and the lighter picture draws fewer.
  const count = tier === "high" ? 1500 : 900;
  const made = React.useMemo(() => {
    const drops = new Float32Array(count * 3);
    let seed = 7;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let i = 0; i < count; i += 1) {
      drops[i * 3] = box.x0 + rand() * (box.x1 - box.x0);
      drops[i * 3 + 1] = rand() * height;
      drops[i * 3 + 2] = box.z0 + rand() * (box.z1 - box.z0);
    }
    // Two ends a streak, written in place every frame.
    return { drops, positions: new Float32Array(count * 6) };
  }, [count, box.x0, box.x1, box.z0, box.z1, height]);
  const attribute = React.useRef<THREE.BufferAttribute>(null!);
  const streak = 1.1;
  const wind = 0.18;
  useFrame((_, delta) => {
    const { drops, positions } = made;
    const fall = Math.min(0.1, delta) * 11;
    for (let i = 0; i < count; i += 1) {
      let y = drops[i * 3 + 1]! - fall;
      if (y < 0) y += height;
      drops[i * 3 + 1] = y;
      const x = drops[i * 3]!;
      const z = drops[i * 3 + 2]!;
      const o = i * 6;
      positions[o] = x;
      positions[o + 1] = y;
      positions[o + 2] = z;
      positions[o + 3] = x + wind * streak;
      positions[o + 4] = y + streak;
      positions[o + 5] = z - wind * 0.3;
    }
    attribute.current.needsUpdate = true;
  });
  return (
    <lineSegments frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute
          ref={attribute}
          attach="attributes-position"
          args={[made.positions, 3]}
          usage={THREE.DynamicDrawUsage}
        />
      </bufferGeometry>
      <lineBasicMaterial
        color="#dbe7f2"
        transparent
        opacity={0.38}
        depthWrite={false}
      />
    </lineSegments>
  );
}

/** A rainy day over `box`, the road's tar from `road.z0` to `road.z1`. */
export function Weather({
  wet,
  box,
  road,
  tier,
}: {
  wet: boolean;
  box: Box;
  road: Box;
  tier: BoardTier;
}) {
  if (!wet) return null;
  return (
    <>
      <Overcast />
      <WetRoad box={road} />
      {/* Over the whole view, not only the road: the shot's box widened. */}
      <RainFall
        box={{
          x0: box.x0 - 40,
          x1: box.x1 + 10,
          z0: box.z0 - 30,
          z1: box.z1 + 30,
        }}
        tier={tier}
      />
    </>
  );
}
