/**
 * What lines a Kenyan road behind its pavements, drawn in the page: wooden
 * power poles with their cross-arms and sagging wires, and flat-topped
 * acacias standing back in the dry grass. Instanced, so a whole street of
 * them is a handful of draw calls. (Shadows show only where the phone
 * draws shadows at all.)
 */
import { Instance, Instances } from "@react-three/drei";
import * as React from "react";
import * as THREE from "three";

import { Still } from "./still";

/** A whole-number hash in [0, 1): the same trees on the server and the phone. */
function unit(seed: number) {
  let h = Math.imul(seed ^ 0x2c1b3c6d, 0x297a2d39);
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  return ((h >>> 0) % 10000) / 10000;
}

export function PowerLine({
  x0,
  x1,
  z,
  every = 32,
}: {
  /** Along x, metres; the line runs at `z`. */
  x0: number;
  x1: number;
  z: number;
  every?: number;
}) {
  const xs = React.useMemo(() => {
    const out: number[] = [];
    for (let x = x0; x <= x1; x += every) out.push(x);
    return out;
  }, [x0, x1, every]);
  const wires = React.useMemo(() => {
    const g = new THREE.BufferGeometry();
    const pts: number[] = [];
    for (const dz of [-0.7, 0, 0.7]) {
      for (let i = 0; i < xs.length - 1; i += 1) {
        const a = xs[i]!;
        const b = xs[i + 1]!;
        // A wire sags between poles (a catenary, near enough a parabola).
        for (let k = 0; k < 12; k += 1) {
          const t0 = k / 12;
          const t1 = (k + 1) / 12;
          const y = (t: number) => 8.6 - 0.55 * 4 * t * (1 - t);
          pts.push(
            a + (b - a) * t0,
            y(t0),
            z + dz,
            a + (b - a) * t1,
            y(t1),
            z + dz,
          );
        }
      }
    }
    g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    return g;
  }, [xs, z]);
  return (
    <group>
      <Instances limit={xs.length}>
        <cylinderGeometry args={[0.1, 0.14, 9, 7]} />
        <meshStandardMaterial color="#5b4230" roughness={0.95} />
        {xs.map((x) => (
          <Instance key={x} position={[x, 4.5, z]} />
        ))}
      </Instances>
      <Instances limit={xs.length}>
        <boxGeometry args={[0.12, 0.12, 1.8]} />
        <meshStandardMaterial color="#4a3526" roughness={0.95} />
        {xs.map((x) => (
          <Instance key={x} position={[x, 8.6, z]} />
        ))}
      </Instances>
      {xs.map((x) => (
        <Still key={x} name="power pole" x={x} z={z} r={0.14} />
      ))}
      <lineSegments geometry={wires}>
        <lineBasicMaterial color="#1d1d1d" />
      </lineSegments>
    </group>
  );
}

/** Flat-topped acacias scattered in a band of ground. */
export function Acacias({
  x0,
  x1,
  z0,
  z1,
  count,
  seed = 1,
  height,
}: {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  count: number;
  seed?: number;
  /** All the same height (m), instead of 4 to 7. */
  height?: number;
}) {
  const trees = React.useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const s = seed * 1000 + i;
        return {
          x: x0 + (x1 - x0) * unit(s),
          z: z0 + (z1 - z0) * unit(s + 7),
          h: height ?? 4 + 3 * unit(s + 13),
          w: 4.5 + 3.5 * unit(s + 19),
          r: unit(s + 23) * Math.PI * 2,
        };
      }),
    [x0, x1, z0, z1, count, seed, height],
  );
  const canopy = React.useMemo(() => {
    // An umbrella: a flattened, slightly lumpy disc of leaves.
    const g = new THREE.SphereGeometry(1, 10, 6);
    g.scale(1, 0.22, 1);
    const pos = g.attributes.position!;
    for (let i = 0; i < pos.count; i += 1) {
      const bump = 0.85 + 0.3 * unit(i * 31 + 5);
      pos.setXYZ(i, pos.getX(i) * bump, pos.getY(i), pos.getZ(i) * bump);
    }
    g.computeVertexNormals();
    return g;
  }, []);
  return (
    <group>
      <Instances limit={trees.length} castShadow>
        <cylinderGeometry args={[0.12, 0.22, 1, 6]} />
        <meshStandardMaterial color="#4d3b2c" roughness={1} />
        {trees.map((t, i) => (
          <Instance
            key={i}
            position={[t.x, t.h / 2, t.z]}
            scale={[1, t.h, 1]}
            rotation={[0, t.r, 0.06]}
          />
        ))}
      </Instances>
      {trees.map((t, i) => (
        <Still key={i} name="acacia" x={t.x} z={t.z} r={0.22} />
      ))}
      <Instances limit={trees.length * 3} geometry={canopy} castShadow>
        <meshStandardMaterial color="#4f6a2c" roughness={0.95} />
        {trees.flatMap((t, i) =>
          // Three layers of leaves, offset: an acacia's umbrella is ragged.
          [0, 1, 2].map((k) => (
            <Instance
              key={`${i}-${k}`}
              position={[
                t.x + Math.cos(t.r + k * 2.1) * t.w * 0.18,
                t.h - k * 0.35,
                t.z + Math.sin(t.r + k * 2.1) * t.w * 0.18,
              ]}
              scale={[
                t.w * (0.5 - k * 0.08),
                t.w * 0.5,
                t.w * (0.42 - k * 0.06),
              ]}
              rotation={[0, t.r + k, 0]}
            />
          )),
        )}
      </Instances>
    </group>
  );
}

/** One acacia at a spot (a scene's own tree). */
export function AcaciaTree({
  x,
  z,
  seed,
  height = 6,
}: {
  x: number;
  z: number;
  seed: number;
  height?: number;
}) {
  return (
    <Acacias
      x0={x}
      x1={x}
      z0={z}
      z1={z}
      count={1}
      seed={seed}
      height={height}
    />
  );
}
