/**
 * The triangle lab's own 3D things: the red reflecting warning triangle
 * (the Traffic Act's s. 53(3) kind, about 45 cm a side, built here from
 * some 50 triangles: a reflective ring, a fluorescent middle, a foot and a
 * prop), and a stopped car's hazard lights, blinking even while the scene
 * stands still.
 */
import { useFrame, useThree } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";

const SIDE = 0.45;

let parts: {
  ring: THREE.BufferGeometry;
  panel: THREE.BufferGeometry;
  foot: THREE.BufferGeometry;
  prop: THREE.BufferGeometry;
  red: THREE.MeshStandardMaterial;
  glow: THREE.MeshStandardMaterial;
  steel: THREE.MeshStandardMaterial;
} | null = null;

/** Built once a visit: every triangle in every scene shares them. */
function triangleParts() {
  if (parts) return parts;
  const h = (SIDE * Math.sqrt(3)) / 2;
  const tri = (side: number, lift: number) => {
    const th = (side * Math.sqrt(3)) / 2;
    return [
      new THREE.Vector2(-side / 2, lift),
      new THREE.Vector2(side / 2, lift),
      new THREE.Vector2(0, lift + th),
    ];
  };
  const outer = new THREE.Shape(tri(SIDE, 0));
  const innerSide = SIDE * 0.62;
  const innerLift = (h - (innerSide * Math.sqrt(3)) / 2) / 3;
  const hole = new THREE.Path(tri(innerSide, innerLift).reverse());
  outer.holes.push(hole);
  const ring = new THREE.ExtrudeGeometry(outer, {
    depth: 0.018,
    bevelEnabled: false,
  });
  const panel = new THREE.ShapeGeometry(
    new THREE.Shape(tri(innerSide, innerLift)),
  );
  panel.translate(0, 0, 0.006);
  const foot = new THREE.BoxGeometry(SIDE * 0.9, 0.025, 0.06);
  const prop = new THREE.BoxGeometry(0.025, 0.02, h * 0.75);
  parts = {
    ring,
    panel,
    foot,
    prop,
    red: new THREE.MeshStandardMaterial({
      color: "#d0101c",
      emissive: "#ff1a12",
      emissiveIntensity: 0.35,
      roughness: 0.3,
      metalness: 0.1,
    }),
    glow: new THREE.MeshStandardMaterial({
      color: "#ff5a2e",
      emissive: "#ff4a1a",
      emissiveIntensity: 0.2,
      roughness: 0.6,
      side: THREE.DoubleSide,
    }),
    steel: new THREE.MeshStandardMaterial({
      color: "#2b2d31",
      roughness: 0.5,
      metalness: 0.6,
    }),
  };
  return parts;
}

/**
 * A warning triangle standing on the road, its face toward `facing`
 * (radians on the flat, x toward z): the way the traffic it warns comes
 * from. `size` enlarges it so it reads in a wide shot.
 */
export function WarningTriangle({
  x,
  z,
  facing,
  size = 1,
  shadows = false,
}: {
  x: number;
  z: number;
  facing: number;
  size?: number;
  shadows?: boolean;
}) {
  const p = triangleParts();
  const h = (SIDE * Math.sqrt(3)) / 2;
  // The model's face looks down +z: turn it to `facing`.
  const yaw = Math.PI / 2 - facing;
  return (
    <group position={[x, 0, z]} rotation={[0, yaw, 0]} scale={size}>
      <group position={[0, 0.03, 0]} rotation={[-0.16, 0, 0]}>
        <mesh geometry={p.ring} material={p.red} castShadow={shadows} />
        <mesh geometry={p.panel} material={p.glow} />
      </group>
      <mesh geometry={p.foot} material={p.steel} position={[0, 0.0125, 0]} />
      <mesh
        geometry={p.prop}
        material={p.steel}
        position={[0, h * 0.33, -h * 0.3]}
        rotation={[-0.95, 0, 0]}
      />
    </group>
  );
}

/**
 * A car's four hazard lamps, blinking about 1.4 times a second. The scene
 * draws only on change when nothing moves, so this asks for a frame at
 * each blink.
 */
export function HazardLights({
  x,
  z,
  heading,
  length = 4.5,
  width = 1.76,
  height = 0.72,
}: {
  /** The car's middle (m) and heading (radians on the flat). */
  x: number;
  z: number;
  heading: number;
  length?: number;
  width?: number;
  height?: number;
}) {
  const invalidate = useThree((s) => s.invalidate);
  const lamp = React.useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#ffb224",
        emissive: "#ff9a00",
        emissiveIntensity: 3,
        toneMapped: false,
      }),
    [],
  );
  const group = React.useRef<THREE.Group>(null);
  React.useEffect(() => {
    const id = window.setInterval(invalidate, 350);
    return () => window.clearInterval(id);
  }, [invalidate]);
  useFrame(() => {
    const on = Math.floor(performance.now() / 350) % 2 === 0;
    if (group.current) group.current.visible = on;
  });
  const corners: [number, number][] = [
    [length / 2 - 0.05, width / 2 - 0.12],
    [length / 2 - 0.05, -width / 2 + 0.12],
    [-length / 2 + 0.05, width / 2 - 0.12],
    [-length / 2 + 0.05, -width / 2 + 0.12],
  ];
  return (
    <group position={[x, 0, z]} rotation={[0, -heading, 0]}>
      <group ref={group}>
        {corners.map(([a, b]) => (
          <mesh key={`${a}${b}`} position={[a, height, b]} material={lamp}>
            <sphereGeometry args={[0.09, 8, 6]} />
          </mesh>
        ))}
      </group>
    </group>
  );
}
