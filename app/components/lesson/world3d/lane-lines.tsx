/**
 * Road markings as 3D strips lying on the tar: long centre lines, broken
 * or solid, stop lines and arrows, in the scene's own units. Each dash is
 * one instance (drei `<Instances>`) of one shared flat quad, so a road a
 * few hundred metres long costs two draw calls and stays crisp at any distance (the painted layer of
 * `FlatGround` is one canvas over the whole ground: right for a junction,
 * too big for a long country road).
 */
import { Instance, Instances } from "@react-three/drei";
import * as React from "react";
import * as THREE from "three";

export type LaneLine = {
  /** Scene units, on the flat. */
  from: { x: number; y: number };
  to: { x: number; y: number };
  /** Metres. */
  width?: number;
  colour?: "white" | "yellow";
  /** Paint and gap along the line (m): a broken line, paint first. */
  dash?: readonly [number, number];
};

const COLOURS = { white: "#ecebe4", yellow: "#e2ad1f" } as const;

type Dash = {
  position: [number, number, number];
  /** Its turn about the vertical (radians). */
  yaw: number;
  /** Its length along the line and its width (m). */
  scale: [number, number, number];
};

/** Every dash of these lines, per colour. */
function dashes(lines: readonly LaneLine[], metre: number) {
  const out: Record<keyof typeof COLOURS, Dash[]> = { white: [], yellow: [] };
  for (const line of lines) {
    const ax = line.from.x / metre;
    const az = line.from.y / metre;
    const dx = line.to.x / metre - ax;
    const dz = line.to.y / metre - az;
    const length = Math.hypot(dx, dz);
    if (length < 1e-6) continue;
    const ux = dx / length;
    const uz = dz / length;
    // The quad's length runs along x before it is turned to the line.
    const yaw = -Math.atan2(uz, ux);
    const width = line.width ?? 0.15;
    const [paint, gap] = line.dash ?? [length, 0];
    for (let s = 0; s < length; s += paint + gap) {
      const piece = Math.min(paint, length - s);
      if (piece <= 0.01) break;
      const mid = s + piece / 2;
      out[line.colour ?? "white"].push({
        position: [ax + ux * mid, 0, az + uz * mid],
        yaw,
        scale: [piece, 1, width],
      });
      if (gap <= 0) break;
    }
  }
  return out;
}

/** One flat square on the road, shared by every dash of every line. */
const FLAT = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const PAINT = Object.fromEntries(
  (Object.keys(COLOURS) as (keyof typeof COLOURS)[]).map((c) => [
    c,
    new THREE.MeshStandardMaterial({
      color: COLOURS[c],
      roughness: 0.7,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  ]),
) as Record<keyof typeof COLOURS, THREE.MeshStandardMaterial>;

export function LaneLines({
  lines,
  metre,
}: {
  lines: readonly LaneLine[];
  /** Scene units in a metre. */
  metre: number;
}) {
  const all = React.useMemo(() => dashes(lines, metre), [lines, metre]);
  return (
    <>
      {(Object.keys(all) as (keyof typeof COLOURS)[]).map((c) =>
        all[c].length ? (
          // Each colour one draw call: drei's instances of one quad.
          <Instances
            key={c}
            limit={all[c].length}
            range={all[c].length}
            geometry={FLAT}
            material={PAINT[c]}
            receiveShadow
            frustumCulled={false}
            position-y={0.022}
            dispose={null}
          >
            {all[c].map((d, i) => (
              <Instance
                key={i}
                position={d.position}
                rotation={[0, d.yaw, 0]}
                scale={d.scale}
              />
            ))}
          </Instances>
        ) : null,
      )}
    </>
  );
}
