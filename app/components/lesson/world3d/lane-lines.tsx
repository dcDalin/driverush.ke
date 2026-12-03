/**
 * Road markings as 3D strips lying on the tar: long centre lines, broken
 * or solid, stop lines and arrows, in the scene's own units. Each dash is
 * one instance of a flat quad, so a road a few hundred metres long costs
 * two draw calls and stays crisp at any distance (the painted layer of
 * `FlatGround` is one canvas over the whole ground: right for a junction,
 * too big for a long country road).
 */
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

/** Every dash of these lines, as a matrix per colour. */
function dashes(lines: readonly LaneLine[], metre: number) {
  const out: Record<keyof typeof COLOURS, THREE.Matrix4[]> = {
    white: [],
    yellow: [],
  };
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const at = new THREE.Vector3();
  const size = new THREE.Vector3();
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
    q.setFromAxisAngle(up, -Math.atan2(uz, ux));
    const width = line.width ?? 0.15;
    const [paint, gap] = line.dash ?? [length, 0];
    for (let s = 0; s < length; s += paint + gap) {
      const piece = Math.min(paint, length - s);
      if (piece <= 0.01) break;
      const mid = s + piece / 2;
      at.set(ax + ux * mid, 0, az + uz * mid);
      size.set(piece, 1, width);
      out[line.colour ?? "white"].push(
        new THREE.Matrix4().compose(at, q, size),
      );
      if (gap <= 0) break;
    }
  }
  return out;
}

export function LaneLines({
  lines,
  metre,
}: {
  lines: readonly LaneLine[];
  /** Scene units in a metre. */
  metre: number;
}) {
  const meshes = React.useMemo(() => {
    const geometry = new THREE.PlaneGeometry(1, 1);
    geometry.rotateX(-Math.PI / 2);
    const all = dashes(lines, metre);
    return (Object.keys(all) as (keyof typeof COLOURS)[]).flatMap((c) => {
      const list = all[c];
      if (!list.length) return [];
      const material = new THREE.MeshStandardMaterial({
        color: COLOURS[c],
        roughness: 0.7,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const mesh = new THREE.InstancedMesh(geometry, material, list.length);
      list.forEach((m, i) => mesh.setMatrixAt(i, m));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.receiveShadow = true;
      mesh.position.y = 0.022;
      mesh.frustumCulled = false;
      return [mesh];
    });
  }, [lines, metre]);
  React.useEffect(
    () => () => {
      for (const m of meshes) {
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
        m.dispose();
      }
    },
    [meshes],
  );
  return (
    <>
      {meshes.map((m, i) => (
        <primitive key={i} object={m} />
      ))}
    </>
  );
}
