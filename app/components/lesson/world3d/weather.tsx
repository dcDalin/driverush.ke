/**
 * Rain for a theory scene, as `extras` on the stage (`SceneStage`):
 *
 *  - `Overcast`: the sun dimmed behind cloud, a grey sky dome, the haze
 *    greyed;
 *  - `WetRoad`: a dark, shiny film over the tar that takes the sky's
 *    reflections, under the paint;
 *  - `RainFall`: streaks falling through the part of the scene in view,
 *    one buffer of lines moved each frame (cheap on any phone).
 *
 * `Weather` puts the three together for a wet road. Metres.
 */
import { useFrame, useThree } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";

import type { BoardTier } from "~/lib/board/quality";

export type Box = { x0: number; x1: number; z0: number; z1: number };

/** The sun behind cloud: dimmer light, a grey sky and haze. */
export function Overcast() {
  const { scene, camera } = useThree();
  React.useEffect(() => {
    const changed: { light: THREE.Light; was: number }[] = [];
    scene.traverse((n) => {
      const l = n as THREE.Light;
      if ((l as THREE.DirectionalLight).isDirectionalLight) {
        changed.push({ light: l, was: l.intensity });
        l.intensity *= 0.32;
      } else if ((l as THREE.HemisphereLight).isHemisphereLight) {
        changed.push({ light: l, was: l.intensity });
        l.intensity *= 0.85;
      }
    });
    const fog = scene.fog instanceof THREE.Fog ? scene.fog : null;
    const fogColour = fog?.color.clone();
    fog?.color.set("#aab1b7");
    return () => {
      for (const c of changed) c.light.intensity = c.was;
      if (fog && fogColour) fog.color.copy(fogColour);
    };
  }, [scene]);
  const dome = React.useMemo(() => {
    const geometry = new THREE.SphereGeometry(1, 32, 16);
    const top = new THREE.Color("#7b858f");
    const low = new THREE.Color("#b7bdc2");
    const pos = geometry.attributes.position!;
    const colours = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i += 1) {
      const k = Math.min(1, Math.max(0, pos.getY(i) * 1.6));
      c.copy(low).lerp(top, k);
      colours.set([c.r, c.g, c.b], i * 3);
    }
    geometry.setAttribute("color", new THREE.BufferAttribute(colours, 3));
    const material = new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = -10;
    mesh.frustumCulled = false;
    return mesh;
  }, []);
  useFrame(() => {
    const far = (camera as THREE.PerspectiveCamera).far ?? 600;
    dome.position.copy(camera.position);
    dome.scale.setScalar(far * 0.9);
  });
  return <primitive object={dome} />;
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
  const count = tier === "high" ? 5000 : 1800;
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
    const positions = new Float32Array(count * 6);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage),
    );
    const material = new THREE.LineBasicMaterial({
      color: "#dbe7f2",
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    });
    const lines = new THREE.LineSegments(geometry, material);
    lines.frustumCulled = false;
    return { drops, positions, geometry, lines };
  }, [count, box.x0, box.x1, box.z0, box.z1, height]);
  React.useEffect(
    () => () => {
      made.geometry.dispose();
      (made.lines.material as THREE.Material).dispose();
    },
    [made],
  );
  const streak = 1.1;
  const wind = 0.18;
  useFrame((_, delta) => {
    const { drops, positions, geometry } = made;
    const fall = Math.min(0.1, delta) * 11;
    for (let i = 0; i < count; i += 1) {
      let y = drops[i * 3 + 1]! - fall;
      if (y < 0) y += height;
      drops[i * 3 + 1] = y;
      const x = drops[i * 3]!;
      const z = drops[i * 3 + 2]!;
      positions.set(
        [x, y, z, x + wind * streak, y + streak, z - wind * 0.3],
        i * 6,
      );
    }
    geometry.attributes.position!.needsUpdate = true;
  });
  return <primitive object={made.lines} />;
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
