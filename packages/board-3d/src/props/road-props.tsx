/**
 * Small things an instructor puts on the board, built in code at the
 * board's scale (metres, y up, standing on y = 0): a traffic cone, a
 * warning triangle, a person on foot, and the four flashing lamps of a car
 * with its hazards on. Shapes and materials are made once and shared
 * (`dispose={null}`), so a board full of cones costs one of each.
 */
import { useFrame, useThree } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";

import { Edge } from "../table/highlight";

const ORANGE = new THREE.MeshStandardMaterial({
  color: "#f26a1b",
  roughness: 0.6,
});
const WHITE = new THREE.MeshStandardMaterial({
  color: "#f4f4f2",
  roughness: 0.5,
});
const DARK = new THREE.MeshStandardMaterial({
  color: "#2a2d33",
  roughness: 0.8,
});
const RED = new THREE.MeshStandardMaterial({
  color: "#d81e2c",
  roughness: 0.4,
  emissive: "#5a0008",
});

const CONE = new THREE.ConeGeometry(0.26, 0.72, 20, 1, true);
const BAND = new THREE.CylinderGeometry(0.15, 0.19, 0.14, 20, 1, true);
const CONE_FOOT = new THREE.BoxGeometry(0.62, 0.05, 0.62);

/** A traffic cone, about 75 cm tall. */
export function Cone() {
  return (
    <group dispose={null}>
      <mesh
        geometry={CONE_FOOT}
        material={DARK}
        position-y={0.025}
        castShadow
      />
      <mesh geometry={CONE} material={ORANGE} position-y={0.41} castShadow>
        <Edge />
      </mesh>
      <mesh geometry={BAND} material={WHITE} position-y={0.47} />
    </group>
  );
}

const TRIANGLE = (() => {
  const outer = new THREE.Shape();
  const r = 0.42;
  const corner = (a: number, k: number) =>
    [Math.sin(a) * r * k, Math.cos(a) * r * k] as const;
  const corners = [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3];
  corners.forEach((a, i) => {
    const [x, y] = corner(a, 1);
    if (i === 0) outer.moveTo(x, y);
    else outer.lineTo(x, y);
  });
  outer.closePath();
  const hole = new THREE.Path();
  corners.forEach((a, i) => {
    const [x, y] = corner(a, 0.55);
    if (i === 0) hole.moveTo(x, y);
    else hole.lineTo(x, y);
  });
  hole.closePath();
  outer.holes.push(hole);
  const shape = new THREE.ExtrudeGeometry(outer, {
    depth: 0.03,
    bevelEnabled: false,
  });
  shape.translate(0, r / 2, -0.015);
  return shape;
})();
const LEG = new THREE.BoxGeometry(0.03, 0.03, 0.4);

/** A red warning triangle, standing and facing the way it points (-z). */
export function WarningTriangle() {
  return (
    <group dispose={null}>
      <mesh
        geometry={TRIANGLE}
        material={RED}
        position-y={0.06}
        rotation-x={-0.25}
        castShadow
      >
        <Edge />
      </mesh>
      <mesh geometry={LEG} material={DARK} position={[-0.25, 0.02, 0.12]} />
      <mesh geometry={LEG} material={DARK} position={[0.25, 0.02, 0.12]} />
    </group>
  );
}

const BODY = new THREE.CapsuleGeometry(0.2, 0.75, 4, 12);
const HEAD = new THREE.SphereGeometry(0.13, 16, 12);
const LEGS = new THREE.CapsuleGeometry(0.09, 0.62, 4, 8);
const SKIN = new THREE.MeshStandardMaterial({
  color: "#6b4430",
  roughness: 0.7,
});

/** A person on foot, about 1.7 m tall, in a shirt of `colour`. */
export function Pedestrian({ colour = "#2554d8" }: { colour?: string }) {
  const shirt = React.useMemo(
    () => new THREE.MeshStandardMaterial({ color: colour, roughness: 0.7 }),
    [colour],
  );
  React.useEffect(() => () => shirt.dispose(), [shirt]);
  return (
    <group>
      <mesh
        geometry={LEGS}
        material={DARK}
        position={[-0.1, 0.4, 0]}
        castShadow
        dispose={null}
      >
        <Edge />
      </mesh>
      <mesh
        geometry={LEGS}
        material={DARK}
        position={[0.1, 0.4, 0]}
        castShadow
        dispose={null}
      >
        <Edge />
      </mesh>
      <mesh
        geometry={BODY}
        material={shirt}
        position-y={1.12}
        castShadow
        dispose={null}
      >
        <Edge />
      </mesh>
      <mesh
        geometry={HEAD}
        material={SKIN}
        position-y={1.62}
        castShadow
        dispose={null}
      >
        <Edge />
      </mesh>
    </group>
  );
}

const LAMP = new THREE.BoxGeometry(0.34, 0.16, 0.14);
/** Shared by every car with its hazards on, so they flash together. */
const HAZARD = new THREE.MeshStandardMaterial({
  color: "#ffb21f",
  emissive: "#ff9800",
  emissiveIntensity: 3,
  toneMapped: false,
});
/** The amber the lamps throw on the road: what is seen from above. */
const POOL = new THREE.CircleGeometry(0.5, 24);
const POOL_PAINT = new THREE.MeshBasicMaterial({
  color: "#ffa51f",
  transparent: true,
  opacity: 0.45,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
});
/** One flash a second, as a car's hazards go. */
const BLINK_MS = 1000;

/**
 * A car's hazard lamps at its four corners, flashing, with the glow they
 * throw on the road. For a car `length` long and `width` wide whose nose
 * points down -z (the board's saloon by default).
 */
export function HazardLights({
  length = 4.2,
  width = 1.8,
}: {
  length?: number;
  width?: number;
}) {
  const invalidate = useThree((s) => s.invalidate);
  // A board drawn on demand still flashes: one frame at each change.
  React.useEffect(() => {
    const timer = setInterval(() => invalidate(), BLINK_MS / 2);
    return () => clearInterval(timer);
  }, [invalidate]);
  useFrame(() => {
    const on = Math.floor(performance.now() / (BLINK_MS / 2)) % 2 === 0;
    HAZARD.emissiveIntensity = on ? 3 : 0;
    HAZARD.color.set(on ? "#ffb21f" : "#6b4a10");
    POOL_PAINT.opacity = on ? 0.45 : 0;
  });
  const x = width / 2 - 0.12;
  const z = length / 2 + 0.02;
  const corners: [number, number][] = [
    [-x, -z],
    [x, -z],
    [-x, z],
    [x, z],
  ];
  return (
    <group dispose={null}>
      {corners.map(([px, pz]) => (
        <group key={`${px}:${pz}`} position={[px, 0, pz]}>
          <mesh geometry={LAMP} material={HAZARD} position-y={0.8} />
          <mesh
            geometry={POOL}
            material={POOL_PAINT}
            rotation-x={-Math.PI / 2}
            position-y={0.08}
            renderOrder={6}
          />
        </group>
      ))}
    </group>
  );
}
