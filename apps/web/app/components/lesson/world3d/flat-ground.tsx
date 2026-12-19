/**
 * Any theory scene's ground in 3D, written as data (`GroundSpec`) in the
 * scene's own units, so a block describes its junction or crossing with
 * the same numbers its physics uses:
 *
 *  - `surfaces`: tar, paving, murram or grass, as rectangles or polygons
 *    (later ones lie on earlier ones), each with its real texture (Poly
 *    Haven, CC0) tiled by the metre;
 *  - `slabs`: raised pavements, islands and kerbs (15 cm unless said);
 *  - `paint`: lines (solid or dashed, white or yellow), zebras, filled
 *    shapes (a box junction, an arrow), drawn in the page onto one layer
 *    over the ground, so they are crisp and cost no download.
 *
 * Grass runs on to the horizon beyond everything.
 */
import { useThree } from "@react-three/fiber";
import { useSturdyTexture } from "@workspace/board-3d/use-sturdy-texture";
import * as React from "react";
import * as THREE from "three";

import { along, hashOf, wearPaint, weatherTar } from "./road-wear";
import { GroundPatches } from "./verge-life";
import { TEXTURES } from "./world-assets.gen";

export type Pt = { x: number; y: number };
export type Rect = { x: number; y: number; w: number; h: number };
type Shape = Rect | { points: readonly Pt[] };

export type Surface = { kind: GroundName } & Shape;
export type Slab = Rect & {
  /** Metres above the road (a kerb is 0.15). */
  height?: number;
  kind?: "paving" | "grass" | "earth";
};
export type Paint =
  | {
      kind: "line";
      points: readonly Pt[];
      /** Metres. */
      width?: number;
      colour?: "white" | "yellow" | "red";
      /** Paint and gap along the line (m): a broken line. */
      dash?: readonly [number, number];
    }
  | { kind: "zebra"; rect: Rect; across: "x" | "y" }
  | {
      kind: "fill";
      points: readonly Pt[];
      colour?: "white" | "yellow";
    };

export type GroundSpec = {
  /** Scene units in a metre. */
  metre: number;
  /** The scene's extent (units): the painted layer covers it. */
  width: number;
  height: number;
  surfaces: readonly Surface[];
  slabs?: readonly Slab[];
  paint?: readonly Paint[];
  /**
   * Each lane's middle line (units), where the tar's oil band runs
   * (`road-wear.ts`). Left out: the tar wears without bands.
   */
  lanes?: readonly (readonly Pt[])[];
};

const COLOURS = { white: "#ecebe4", yellow: "#e2ad1f", red: "#c8231c" };
const TINT: Record<GroundName, string> = {
  tar: "#8a8a8a",
  paving: "#d8d4ca",
  earth: "#e2c7b0",
  grass: "#d6cf9a",
};

/** The surfaces a ground can be made of (the rest are buildings'). */
const GROUND_NAMES = ["tar", "paving", "earth", "grass"] as const;
type GroundName = (typeof GROUND_NAMES)[number];

const isRect = (s: Shape): s is Rect => "w" in s;

/** One surface's texture set, tiled by the metre in world space. */
function useSurfaceMaps() {
  const names = GROUND_NAMES;
  // The sturdy loader's cache, which the warm-up fills (`warm.ts`): the
  // colours as colours, the normals kept linear. Tiled on clones (a clone
  // shares the picture on the GPU), so the cached ones stay as loaded.
  const colours = useSturdyTexture(names.map((n) => TEXTURES[n].colour));
  const normals = useSturdyTexture(
    names.flatMap((n) => TEXTURES[n].normal ?? []),
    { data: true },
  );
  const gl = useThree((s) => s.gl);
  return React.useMemo(() => {
    const out = {} as Record<
      GroundName,
      { map: THREE.Texture; normalMap: THREE.Texture | null; metres: number }
    >;
    const anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
    const tiled = (tex: THREE.Texture) => {
      const c = tex.clone();
      c.wrapS = c.wrapT = THREE.RepeatWrapping;
      c.anisotropy = anisotropy;
      c.needsUpdate = true;
      return c;
    };
    let n = 0;
    names.forEach((name, i) => {
      const t = TEXTURES[name];
      const normal = t.normal ? normals[n++]! : null;
      out[name] = {
        map: tiled(colours[i]!),
        normalMap: normal ? tiled(normal) : null,
        metres: t.metres,
      };
    });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [colours, normals, gl]);
}

/** A flat shape's geometry, in metres, with UVs of one per `metres`. */
function shapeGeometry(shape: Shape, metre: number, metres: number) {
  const pts: Pt[] = isRect(shape)
    ? [
        { x: shape.x, y: shape.y },
        { x: shape.x + shape.w, y: shape.y },
        { x: shape.x + shape.w, y: shape.y + shape.h },
        { x: shape.x, y: shape.y + shape.h },
      ]
    : [...shape.points];
  // The shape is drawn in (x, -z) and laid flat, so it faces up.
  const s = new THREE.Shape(
    pts.map((p) => new THREE.Vector2(p.x / metre, -p.y / metre)),
  );
  const geometry = new THREE.ShapeGeometry(s);
  geometry.rotateX(-Math.PI / 2);
  const pos = geometry.attributes.position!;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i += 1) {
    uv[i * 2] = pos.getX(i) / metres;
    uv[i * 2 + 1] = pos.getZ(i) / metres;
  }
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return geometry;
}

function useMaterials(maps: ReturnType<typeof useSurfaceMaps>) {
  return React.useMemo(() => {
    const out = {} as Record<GroundName, THREE.MeshStandardMaterial>;
    for (const n of GROUND_NAMES) {
      out[n] = new THREE.MeshStandardMaterial({
        map: maps[n].map,
        normalMap: maps[n].normalMap,
        normalScale: new THREE.Vector2(0.6, 0.6),
        roughness: n === "tar" ? 0.88 : 0.97,
        color: TINT[n],
      });
    }
    return out;
  }, [maps]);
}

/** The painted layer: every line, zebra and fill, on one canvas. */
function usePaint(spec: GroundSpec) {
  const gl = useThree((s) => s.gl);
  return React.useMemo(() => {
    const tars = spec.surfaces.filter((s) => s.kind === "tar");
    if (!spec.paint?.length && !tars.length) return null;
    const wM = spec.width / spec.metre;
    const hM = spec.height / spec.metre;
    const perMetre = Math.min(48, 8192 / Math.max(wM, hM));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(wM * perMetre);
    canvas.height = Math.round(hM * perMetre);
    const k = perMetre / spec.metre; // canvas pixels per scene unit
    const ctx = canvas.getContext("2d")!;
    ctx.globalAlpha = 0.92;
    for (const p of spec.paint ?? []) {
      if (p.kind === "line") {
        ctx.strokeStyle = COLOURS[p.colour ?? "white"];
        ctx.lineWidth = (p.width ?? 0.12) * perMetre;
        ctx.lineCap = "butt";
        ctx.setLineDash(
          p.dash ? [p.dash[0] * perMetre, p.dash[1] * perMetre] : [],
        );
        ctx.beginPath();
        p.points.forEach((pt, i) =>
          i ? ctx.lineTo(pt.x * k, pt.y * k) : ctx.moveTo(pt.x * k, pt.y * k),
        );
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (p.kind === "zebra") {
        const r = p.rect;
        ctx.fillStyle = COLOURS.white;
        const bar = 0.5 * spec.metre;
        if (p.across === "y") {
          // Bars run along x, stacked down y (a road along x).
          for (
            let y = r.y + bar * 0.7;
            y < r.y + r.h - bar * 0.5;
            y += bar * 2
          ) {
            ctx.fillRect(r.x * k, y * k, r.w * k, bar * k);
          }
        } else {
          for (
            let x = r.x + bar * 0.7;
            x < r.x + r.w - bar * 0.5;
            x += bar * 2
          ) {
            ctx.fillRect(x * k, r.y * k, bar * k, r.h * k);
          }
        }
      } else {
        ctx.fillStyle = COLOURS[p.colour ?? "white"];
        ctx.beginPath();
        p.points.forEach((pt, i) =>
          i ? ctx.lineTo(pt.x * k, pt.y * k) : ctx.moveTo(pt.x * k, pt.y * k),
        );
        ctx.closePath();
        ctx.fill();
      }
    }
    // No tar here is fresh: the paint worn, patches and cracks, oil down
    // each lane, murram dust along the tar's edges (`road-wear.ts`).
    const seed = hashOf(`${spec.width}x${spec.height}:${tars.length}`);
    wearPaint(ctx, seed);
    if (tars.length) {
      const tar = new Path2D();
      for (const s of tars) {
        const pts: Pt[] = isRect(s)
          ? [
              { x: s.x, y: s.y },
              { x: s.x + s.w, y: s.y },
              { x: s.x + s.w, y: s.y + s.h },
              { x: s.x, y: s.y + s.h },
            ]
          : [...s.points];
        pts.forEach((p, i) =>
          i ? tar.lineTo(p.x * k, p.y * k) : tar.moveTo(p.x * k, p.y * k),
        );
        tar.closePath();
      }
      weatherTar(ctx, {
        perMetre,
        tar,
        lanes: (spec.lanes ?? []).map((line) =>
          line.flatMap((p, i) =>
            i
              ? along(
                  { x: line[i - 1]!.x * k, y: line[i - 1]!.y * k },
                  { x: p.x * k, y: p.y * k },
                  perMetre * 2,
                ).slice(1)
              : [{ x: p.x * k, y: p.y * k }],
          ),
        ),
        seed,
      });
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
    return { texture, wM, hM };
  }, [spec, gl]);
}

export function FlatGround({ spec }: { spec: GroundSpec }) {
  const maps = useSurfaceMaps();
  const materials = useMaterials(maps);
  const paint = usePaint(spec);
  const m = spec.metre;
  const surfaces = React.useMemo(
    () =>
      spec.surfaces.map((s, i) => ({
        geometry: shapeGeometry(s, m, maps[s.kind].metres),
        material: materials[s.kind],
        // Later surfaces lie a hair above earlier ones.
        y: 0.001 * (i + 1),
      })),
    [spec.surfaces, m, maps, materials],
  );
  const kerb = React.useMemo(
    () => new THREE.MeshStandardMaterial({ color: "#8f8c84", roughness: 0.92 }),
    [],
  );
  const grassFar = React.useMemo(() => {
    const g = maps.grass.map.clone();
    g.repeat.set(300 / maps.grass.metres, 300 / maps.grass.metres);
    g.needsUpdate = true;
    return new THREE.MeshStandardMaterial({
      map: g,
      roughness: 1,
      color: TINT.grass,
    });
  }, [maps]);
  const cx = spec.width / m / 2;
  const cz = spec.height / m / 2;
  return (
    <group>
      <mesh
        position={[cx, -0.02, cz]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={grassFar}
        receiveShadow
      >
        <planeGeometry args={[300, 300]} />
      </mesh>
      {/* Patches of bare murram, dry grass and scrub; footpaths. */}
      <GroundPatches
        x0={cx - 150}
        x1={cx + 150}
        z0={cz - 150}
        z1={cz + 150}
        seed={hashOf(`${spec.width}x${spec.height}`)}
      />
      {surfaces.map((s, i) => (
        <mesh
          key={i}
          geometry={s.geometry}
          material={s.material}
          position-y={s.y}
          receiveShadow
        />
      ))}
      {paint ? (
        <mesh
          position={[paint.wM / 2, 0.02, paint.hM / 2]}
          rotation={[-Math.PI / 2, 0, 0]}
          receiveShadow
        >
          <planeGeometry args={[paint.wM, paint.hM]} />
          <meshStandardMaterial
            map={paint.texture}
            transparent
            roughness={0.7}
            depthWrite={false}
          />
        </mesh>
      ) : null}
      {(spec.slabs ?? []).map((s, i) => {
        const h = s.height ?? 0.15;
        const top = materials[s.kind ?? "paving"];
        return (
          <mesh
            key={`slab-${i}`}
            position={[(s.x + s.w / 2) / m, h / 2, (s.y + s.h / 2) / m]}
            material={[kerb, kerb, top, kerb, kerb, kerb]}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[s.w / m, h, s.h / m]} />
          </mesh>
        );
      })}
    </group>
  );
}

/** How high the ground is at a spot (m, flat position in metres). */
export function slabHeightAt(spec: GroundSpec, x: number, z: number): number {
  let top = 0;
  for (const s of spec.slabs ?? []) {
    const x0 = s.x / spec.metre;
    const z0 = s.y / spec.metre;
    if (
      x >= x0 &&
      x <= x0 + s.w / spec.metre &&
      z >= z0 &&
      z <= z0 + s.h / spec.metre
    ) {
      top = Math.max(top, s.height ?? 0.15);
    }
  }
  return top;
}
