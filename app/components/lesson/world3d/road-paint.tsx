/**
 * Road paint as real geometry, for the blocks that lay out their own roads
 * (the triangle lab's bend, the mirrors' dual carriageway, the hotspot
 * streets): lines, broken lines and zebra bars, each a strip of quads a
 * hair above the ground, one mesh per colour. Unlike `GroundSpec.paint`
 * it needs no canvas the size of the scene, so a long road costs a few
 * hundred triangles, and it can sit on a raised kerb (`lift`).
 */
import * as React from "react";
import * as THREE from "three";

export type PaintPt = { x: number; y: number };

export type PaintStroke = {
  /** Scene units. */
  points: readonly PaintPt[];
  /** Metres across. */
  width?: number;
  colour?: "white" | "yellow" | "red" | (string & {});
  /** Paint and gap along the line (m): a broken line. */
  dash?: readonly [number, number];
  /** Metres above the road (a kerb's top is 0.15). */
  lift?: number;
};

export const PAINT = { white: "#ecebe4", yellow: "#e2ad1f", red: "#c8231c" };

const colourOf = (c: PaintStroke["colour"]) =>
  c === undefined ? PAINT.white : c in PAINT ? PAINT[c as "white"] : c;

/** Quads for one stroke, in metres, onto `out` (x, y, z per vertex). */
function strokeQuads(stroke: PaintStroke, metre: number, out: number[]) {
  const half = (stroke.width ?? 0.12) / 2;
  const y = (stroke.lift ?? 0) + 0.03;
  const [on, off] = stroke.dash ?? [Infinity, 0];
  const period = on + off;
  let s = 0; // metres along the whole line
  const pts = stroke.points.map((p) => ({ x: p.x / metre, z: p.y / metre }));
  for (let i = 0; i + 1 < pts.length; i += 1) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (len < 1e-6) continue;
    const dx = (b.x - a.x) / len;
    const dz = (b.z - a.z) / len;
    const nx = -dz * half;
    const nz = dx * half;
    let u = 0;
    while (u < len) {
      const phase = period === Infinity ? 0 : (s + u) % period;
      const painting = phase < on;
      const left = painting ? on - phase : period - phase;
      const step = Math.min(len - u, left);
      if (painting && step > 1e-4) {
        const x0 = a.x + dx * u;
        const z0 = a.z + dz * u;
        const x1 = a.x + dx * (u + step);
        const z1 = a.z + dz * (u + step);
        out.push(
          x0 - nx, y, z0 - nz,
          x0 + nx, y, z0 + nz,
          x1 + nx, y, z1 + nz,
          x0 - nx, y, z0 - nz,
          x1 + nx, y, z1 + nz,
          x1 - nx, y, z1 - nz,
        ); // prettier-ignore
      }
      u += Math.max(step, 1e-4);
    }
    s += len;
  }
}

/** Every stroke, merged by colour. */
export function RoadPaint({
  strokes,
  metre,
}: {
  strokes: readonly PaintStroke[];
  metre: number;
}) {
  const meshes = React.useMemo(() => {
    const byColour = new Map<string, number[]>();
    for (const stroke of strokes) {
      const colour = colourOf(stroke.colour);
      const out = byColour.get(colour) ?? [];
      strokeQuads(stroke, metre, out);
      byColour.set(colour, out);
    }
    return [...byColour].map(([colour, positions]) => {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute(
        "position",
        new THREE.Float32BufferAttribute(positions, 3),
      );
      geometry.computeVertexNormals();
      const material = new THREE.MeshStandardMaterial({
        color: colour,
        roughness: 0.7,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      });
      return { colour, geometry, material };
    });
  }, [strokes, metre]);
  React.useEffect(
    () => () => {
      for (const m of meshes) {
        m.geometry.dispose();
        m.material.dispose();
      }
    },
    [meshes],
  );
  return (
    <group>
      {meshes.map((m) => (
        <mesh
          key={m.colour}
          geometry={m.geometry}
          material={m.material}
          receiveShadow
        />
      ))}
    </group>
  );
}

/** Zebra bars across a road that runs along x: `x`, `w` the crossing, `y0`..`y1` kerb to kerb. */
export function zebraStrokes(
  x: number,
  w: number,
  y0: number,
  y1: number,
  metre: number,
): PaintStroke[] {
  const bar = 0.5 * metre;
  const out: PaintStroke[] = [];
  for (let y = y0 + bar * 0.95; y < y1 - bar * 0.5; y += bar * 2) {
    out.push({
      points: [
        { x, y },
        { x: x + w, y },
      ],
      width: 0.5,
    });
  }
  return out;
}

/** Text painted flat on the road (a bay's P), facing the camera's side (+z). */
export function RoadText({
  text,
  x,
  z,
  size,
  colour = PAINT.white,
  lift = 0,
}: {
  text: string;
  /** Metres. */
  x: number;
  z: number;
  size: number;
  colour?: string;
  lift?: number;
}) {
  const texture = React.useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = colour;
    ctx.font = "bold 112px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 64, 70);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [text, colour]);
  return (
    <mesh
      position={[x, lift + 0.035, z]}
      rotation={[-Math.PI / 2, 0, 0]}
      receiveShadow
    >
      <planeGeometry args={[size, size]} />
      <meshStandardMaterial
        map={texture}
        transparent
        depthWrite={false}
        roughness={0.7}
      />
    </mesh>
  );
}
