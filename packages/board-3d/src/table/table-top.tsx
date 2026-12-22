/**
 * `<TableTop>`: the Model Town Board as it is in a driving school, painted on
 * a table: the classroom floor far below, a varnished table on four legs,
 * the pale wooden frame with its brass plates, the board's top, and raised
 * from it the yellow kerbs, the green central reserve and the island. Built
 * once; only the cars and the camera move.
 *
 * `<SchoolBrass>`: a sponsoring school's logo engraved on every plate and
 * painted faintly in one green field of the board (the one exception to "no
 * lettering on the board"). Until the logo arrives, or if it never does,
 * the table looks as it does with no sponsor.
 */
import type { ThreeEvent } from "@react-three/fiber";
import {
  BOUNDS,
  type Box,
  COLORS,
  ISLAND_R,
  kerbHighlights,
  kerbSegments,
  onTarmac,
  reserves,
  SPONSOR_PAINT,
  sponsorSpot,
} from "@workspace/board-core/full-board";
import * as React from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import type { BoardTier } from "../quality";
import { useSturdyTexture } from "../use-sturdy-texture";
import { RaisedTurf } from "./board-paint";
import { PLATE, sponsoredPlate } from "./plate";
import {
  BOARD_H,
  BOARD_W,
  CX,
  CZ,
  FLOOR_SHADOW_CORE,
  FLOOR_SHADOW_SHIFT,
  floorShadowTexture,
  floorTexture,
  FRAME,
  KERB_ACROSS,
  KERB_TILE,
  kerbBumpTexture,
  kerbStoneTexture,
  MARGIN,
  plateTexture,
  sharedPicture,
  SUN_OFFSET,
  woodTexture,
} from "./shared";

type Pair = [number, number];

/** The kerbs round the grass, stone by stone: a worn white, a worn black. */
const EDGE_PAINTS = ["#e9e6dc", "#26262a"] as const;

/** The raised greens: a shade darker than the board's grass. */
const GREEN = "#15752b";

/** Stand a flat outline up from the board, with a softened top edge. */
function raise(shape: THREE.Shape, height: number) {
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: height - 0.06,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.06,
    bevelSegments: 2,
    curveSegments: 10,
  });
  // The outline is drawn in board space (x, z); turn it to lie on the table.
  geometry.rotateX(Math.PI / 2);
  geometry.translate(0, height, 0);
  return geometry;
}

/** A raised strip following a line of points on the board. Corners are mitred. */
function stripGeometry(points: Pair[], width: number, height: number) {
  const half = width / 2;
  const left: Pair[] = [];
  const right: Pair[] = [];
  points.forEach(([x, z], i) => {
    const a = points[Math.max(0, i - 1)]!;
    const b = points[Math.min(points.length - 1, i + 1)]!;
    const before: Pair = [x - a[0], z - a[1]];
    const after: Pair = [b[0] - x, b[1] - z];
    const l1 = Math.hypot(before[0], before[1]) || 1;
    const l2 = Math.hypot(after[0], after[1]) || 1;
    const n1: Pair | null = i === 0 ? null : [-before[1] / l1, before[0] / l1];
    const n2: Pair | null =
      i === points.length - 1 ? null : [-after[1] / l2, after[0] / l2];
    const first = n1 ?? n2 ?? [0, 1];
    const second = n2 ?? n1 ?? [0, 1];
    let mx = first[0] + second[0];
    let mz = first[1] + second[1];
    const length = Math.hypot(mx, mz) || 1;
    mx /= length;
    mz /= length;
    const reach = half / Math.max(0.5, mx * first[0] + mz * first[1]);
    left.push([x + mx * reach, z + mz * reach]);
    right.push([x - mx * reach, z - mz * reach]);
  });
  const shape = new THREE.Shape();
  shape.moveTo(left[0]![0], left[0]![1]);
  for (const p of left.slice(1)) shape.lineTo(p[0], p[1]);
  for (const p of right.slice().reverse()) shape.lineTo(p[0], p[1]);
  shape.closePath();
  return raise(shape, height);
}

/**
 * Lay the kerb-stone picture along a kerb: u is metres along its line (so
 * the stones' joints sit across it, a metre apart, round bends too), v is
 * across it, unfolded from the foot of one face over the top to the foot of
 * the other (`kerbStoneTexture`). `at` says, for a point of the outline, how
 * far along the kerb it is and how far off its middle line.
 */
function layStones(
  geometry: THREE.BufferGeometry,
  height: number,
  at: (x: number, z: number) => { along: number; off: number },
  /** A closed kerb's length round, metres: no triangle spans the seam. */
  round?: number,
) {
  const position = geometry.getAttribute("position");
  const uv = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i += 1) {
    const { along, off } = at(position.getX(i), position.getZ(i));
    // down a face, the picture goes on past the top's edge
    const down = Math.max(0, height - position.getY(i));
    const across = off + Math.sign(off) * down;
    uv[i * 2] = along / KERB_TILE;
    uv[i * 2 + 1] = 0.5 + across / KERB_ACROSS;
  }
  // Each triangle has its own corners (extruded shapes are not indexed):
  // one that crosses the seam takes its low corners on round.
  if (round && !geometry.index) {
    const period = round / KERB_TILE;
    for (let t = 0; t < position.count; t += 3) {
      const us = [uv[t * 2]!, uv[t * 2 + 2]!, uv[t * 2 + 4]!];
      if (Math.max(...us) - Math.min(...us) < period / 2) continue;
      us.forEach((u, k) => {
        if (u < period / 2) uv[(t + k) * 2] = u + period;
      });
    }
  }
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return geometry;
}

/** How far along a line of points, and how far to its left, a point is. */
function alongLine(points: Pair[]) {
  const at: number[] = [0];
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1]!;
    const b = points[i]!;
    at.push(at[i - 1]! + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  return (x: number, z: number) => {
    let best = { along: 0, off: 0, gap: Infinity };
    for (let i = 0; i < points.length - 1; i += 1) {
      const a = points[i]!;
      const b = points[i + 1]!;
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const span = dx * dx + dz * dz || 1;
      const t = clamp01(((x - a[0]) * dx + (z - a[1]) * dz) / span);
      const px = a[0] + dx * t;
      const pz = a[1] + dz * t;
      const gap = Math.hypot(x - px, z - pz);
      if (gap < best.gap - 1e-6) {
        const side = dx * (z - a[1]) - dz * (x - a[0]) > 0 ? 1 : -1;
        best = { along: at[i]! + Math.sqrt(span) * t, off: side * gap, gap };
      }
    }
    return best;
  };
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Metres in from each end of a kerb its picture starts, past the joint. */
const END_IN = 0.06;

/**
 * A kerb along a line of points, its stones laid along it: a whole number of
 * them, each near a metre, so it starts and ends on a stone's end, and its
 * end faces show the stone, not the dark of a joint.
 */
function kerbStrip(points: Pair[], width: number, height: number) {
  const at = alongLine(points);
  let length = 0;
  for (let i = 1; i < points.length; i += 1) {
    length += Math.hypot(
      points[i]![0] - points[i - 1]![0],
      points[i]![1] - points[i - 1]![1],
    );
  }
  const stones = Math.max(1, Math.round(length));
  const scale = (stones - END_IN * 2) / Math.max(length, 1e-6);
  return layStones(stripGeometry(points, width, height), height, (x, z) => {
    const p = at(x, z);
    return { along: END_IN + p.along * scale, off: p.off };
  });
}

function roundedRect(r: Box, inset: number, radius: number) {
  const x0 = r.x0 + inset;
  const x1 = r.x1 - inset;
  const z0 = r.z0 + inset;
  const z1 = r.z1 - inset;
  const shape = new THREE.Shape();
  shape.moveTo(x0 + radius, z0);
  shape.lineTo(x1 - radius, z0);
  shape.absarc(x1 - radius, z0 + radius, radius, -Math.PI / 2, 0, false);
  shape.lineTo(x1, z1 - radius);
  shape.absarc(x1 - radius, z1 - radius, radius, 0, Math.PI / 2, false);
  shape.lineTo(x0 + radius, z1);
  shape.absarc(x0 + radius, z1 - radius, radius, Math.PI / 2, Math.PI, false);
  shape.lineTo(x0, z0 + radius);
  shape.absarc(x0 + radius, z0 + radius, radius, Math.PI, Math.PI * 1.5, false);
  return shape;
}

function disc(radius: number) {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, radius, 0, Math.PI * 2, false);
  return shape;
}

/** A disc with a hole: the island's kerb, round under its green. */
function ring(outer: number, inner: number) {
  const shape = disc(outer);
  const hole = new THREE.Path();
  hole.absarc(0, 0, inner, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  return shape;
}

/** The small kerb round the grass: metres across and high. */
const EDGE_W = 0.22;
const EDGE_H = 0.14;
/** Kerb lines whose ends are this close are one line. */
const JOIN = 0.05;

/**
 * Every road edge on the board as lines of points, the short pieces of
 * `kerbSegments` joined end to end, each moved onto the grass by half a
 * small kerb's width so the road keeps every centimetre.
 */
function grassEdges(): Pair[][] {
  const lines: Pair[][] = kerbSegments()
    .filter((k) => Math.hypot(k.bx - k.ax, k.bz - k.az) > 0.01)
    .map((k) => [
      [k.ax, k.az],
      [k.bx, k.bz],
    ]);
  const same = (a: Pair, b: Pair) =>
    Math.hypot(a[0] - b[0], a[1] - b[1]) < JOIN;
  // join lines that meet, turning one round where it must
  let joined = true;
  while (joined) {
    joined = false;
    outer: for (let i = 0; i < lines.length; i += 1) {
      for (let j = i + 1; j < lines.length; j += 1) {
        const a = lines[i]!;
        const b = lines[j]!;
        let line: Pair[] | null = null;
        if (same(a.at(-1)!, b[0]!)) line = [...a, ...b.slice(1)];
        else if (same(b.at(-1)!, a[0]!)) line = [...b, ...a.slice(1)];
        else if (same(a.at(-1)!, b.at(-1)!))
          line = [...a, ...b.slice(0, -1).reverse()];
        else if (same(a[0]!, b[0]!))
          line = [...a.slice().reverse(), ...b.slice(1)];
        if (!line) continue;
        lines[i] = line;
        lines.splice(j, 1);
        joined = true;
        break outer;
      }
    }
  }
  return lines.map((line) => {
    // which side is grass: the side that is not road, by the first piece
    const [a, b] = [line[0]!, line[1]!];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    let side = 1;
    const mx = (a[0] + b[0]) / 2;
    const mz = (a[1] + b[1]) / 2;
    const nx = -(b[1] - a[1]) / length;
    const nz = (b[0] - a[0]) / length;
    if (onTarmac(mx + nx * 0.5, mz + nz * 0.5)) side = -1;
    return line.map(([x, z], i): Pair => {
      const p = line[Math.max(0, i - 1)]!;
      const q = line[Math.min(line.length - 1, i + 1)]!;
      const dx = q[0] - p[0];
      const dz = q[1] - p[1];
      const d = Math.hypot(dx, dz) || 1;
      const shift = (side * EDGE_W) / 2;
      return [x + (-dz / d) * shift, z + (dx / d) * shift];
    });
  });
}

/**
 * Metres round the island's kerb, to a whole number of tiles of stones, so
 * the stones meet at the seam.
 */
const ISLAND_ROUND =
  Math.max(1, Math.round((Math.PI * 2 * ISLAND_R) / KERB_TILE)) * KERB_TILE;

/** The raised parts of the board, as shapes: worked out once a page. */
type Raised = {
  kerbs: THREE.BufferGeometry[];
  greens: THREE.BufferGeometry[];
  /** The small white and black kerbs round the grass, as one shape. */
  edges: THREE.BufferGeometry | null;
};
let raised: Raised | null = null;
function raisedParts(): Raised {
  if (raised) return raised;
  const kerbs: THREE.BufferGeometry[] = [];
  const greens: THREE.BufferGeometry[] = [];
  for (const line of kerbHighlights()) {
    kerbs.push(
      kerbStrip(
        line.map((p): Pair => [p.x, p.z]),
        0.5,
        0.3,
      ),
    );
  }
  const edges: THREE.BufferGeometry[] = grassEdges().map((line) =>
    kerbStrip(line, EDGE_W, EDGE_H),
  );
  for (const r of reserves()) {
    greens.push(raise(roundedRect(r, 0.08, 0.5), 0.26));
    // its long sides between the yellow caps, standing just over its green
    for (const x of [r.x0 + 0.12, r.x1 - 0.12]) {
      const z0 = r.z0 > BOUNDS.z0 + 0.1 ? r.z0 + 3 : r.z0 + 0.3;
      const z1 = r.z1 < BOUNDS.z1 - 0.1 ? r.z1 - 3 : r.z1 - 0.3;
      if (z1 - z0 > 0.5) {
        edges.push(
          kerbStrip(
            [
              [x, z0],
              [x, z1],
            ],
            EDGE_W,
            0.3,
          ),
        );
      }
    }
    const xa = r.x0 + 0.3;
    const xb = r.x1 - 0.3;
    if (r.z0 > BOUNDS.z0 + 0.1) {
      kerbs.push(
        kerbStrip(
          [
            [xa, r.z0 + 3],
            [xa, r.z0 + 0.3],
            [xb, r.z0 + 0.3],
            [xb, r.z0 + 3],
          ],
          0.55,
          0.34,
        ),
      );
    }
    if (r.z1 < BOUNDS.z1 - 0.1) {
      kerbs.push(
        kerbStrip(
          [
            [xa, r.z1 - 3],
            [xa, r.z1 - 0.3],
            [xb, r.z1 - 0.3],
            [xb, r.z1 - 3],
          ],
          0.55,
          0.34,
        ),
      );
    }
  }
  // the island's ring of stones: along it round the edge, across it from
  // the middle of the ring (its inside is under the island's green)
  kerbs.push(
    layStones(
      raise(ring(ISLAND_R, ISLAND_R - 0.6), 0.3),
      0.3,
      (x, z) => ({
        along: ((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * ISLAND_ROUND,
        off: Math.hypot(x, z) - (ISLAND_R - 0.25),
      }),
      ISLAND_ROUND,
    ),
  );
  greens.push(raise(disc(ISLAND_R - 0.5), 0.34));
  raised = {
    kerbs,
    greens,
    edges: edges.length > 0 ? mergeGeometries(edges) : null,
  };
  return raised;
}

const HX = BOARD_W / 2 + FRAME + MARGIN;
const HZ = BOARD_H / 2 + FRAME + MARGIN;

/** The table's wood, legs and frame: shapes shared by every table. */
type Woodwork = {
  slab: THREE.BufferGeometry;
  leg: THREE.BufferGeometry;
  bars: THREE.BufferGeometry[];
  plate: THREE.BufferGeometry;
};
let woodwork: Woodwork | null = null;
function woodworkShapes(): Woodwork {
  if (woodwork) return woodwork;
  const leg = new THREE.CylinderGeometry(4.4, 3, 57, 4, 1);
  leg.rotateY(Math.PI / 4);
  const plate = new THREE.PlaneGeometry(PLATE.width, PLATE.depth);
  plate.rotateX(-Math.PI / 2);
  woodwork = {
    slab: new RoundedBoxGeometry(HX * 2, 5, HZ * 2, 3, 1.3),
    leg,
    bars: [BOARD_W + FRAME * 2, BOARD_H].map(
      (length) => new RoundedBoxGeometry(length, 2.2, FRAME, 2, 0.5),
    ),
    plate,
  };
  return woodwork;
}

/** The frame's four bars: x, z, which shape, and turned to run up the board. */
const BARS: [number, number, 0 | 1, boolean][] = [
  [CX, BOUNDS.z0 - FRAME / 2, 0, false],
  [CX, BOUNDS.z1 + FRAME / 2, 0, false],
  [BOUNDS.x0 - FRAME / 2, CZ, 1, true],
  [BOUNDS.x1 + FRAME / 2, CZ, 1, true],
];
/** One plate on each side's bar, each reading from its own side. */
const PLATE_SPOTS: [number, number, number][] = [
  [CX, BOUNDS.z1 + FRAME / 2, 0],
  [BOUNDS.x0 - FRAME / 2, CZ, -Math.PI / 2],
  [CX, BOUNDS.z0 - FRAME / 2, Math.PI],
  [BOUNDS.x1 + FRAME / 2, CZ, Math.PI / 2],
];
const APRONS: [number, number, number, number][] = [
  [0, HZ - 11, HX * 2 - 26, 2.6],
  [0, -(HZ - 11), HX * 2 - 26, 2.6],
  [HX - 11, 0, 2.6, HZ * 2 - 26],
  [-(HX - 11), 0, 2.6, HZ * 2 - 26],
];

/** The table's materials: the same for every table, made once. */
type Finishes = {
  floor: THREE.MeshStandardMaterial;
  varnished: THREE.MeshStandardMaterial;
  legWood: THREE.MeshStandardMaterial;
  beech: THREE.MeshStandardMaterial;
  kerb: THREE.MeshStandardMaterial;
  kerbPlain: THREE.MeshStandardMaterial;
  edge: THREE.MeshStandardMaterial;
  edgePlain: THREE.MeshStandardMaterial;
  green: THREE.MeshStandardMaterial;
  under: THREE.MeshBasicMaterial;
};
let finishes: Finishes | null = null;
function tableFinishes(): Finishes {
  finishes ??= {
    floor: new THREE.MeshStandardMaterial({
      map: sharedPicture("floor", floorTexture),
      roughness: 0.85,
    }),
    varnished: new THREE.MeshStandardMaterial({
      map: sharedPicture("oak", () =>
        woodTexture("#8f5a2c", "#3a1f0b", 7, 11, [1.5, 1.7]),
      ),
      roughness: 0.42,
      envMapIntensity: 0.8,
    }),
    legWood: new THREE.MeshStandardMaterial({
      map: sharedPicture("leg-wood", () =>
        woodTexture("#8f5a2c", "#3a1f0b", 5, 23),
      ),
      roughness: 0.5,
    }),
    beech: new THREE.MeshStandardMaterial({
      map: sharedPicture("beech", () =>
        woodTexture("#c9a06a", "#7a4c20", 3, 29),
      ),
      roughness: 0.4,
      envMapIntensity: 0.8,
    }),
    // painted concrete stones (`kerbStoneTexture`), their relief on the
    // high tier only, as the board's own surfaces
    kerb: new THREE.MeshStandardMaterial({
      map: sharedPicture("kerb-stones", () =>
        kerbStoneTexture([COLORS.yellow]),
      ),
      bumpMap: sharedPicture("kerb-bump", kerbBumpTexture),
      bumpScale: 1.2,
      roughness: 0.62,
    }),
    kerbPlain: new THREE.MeshStandardMaterial({
      map: sharedPicture("kerb-stones", () =>
        kerbStoneTexture([COLORS.yellow]),
      ),
      roughness: 0.62,
    }), // the small kerbs round the grass: stones painted white and black in
    // turn, as Kenyan roads have them
    edge: new THREE.MeshStandardMaterial({
      map: sharedPicture("kerb-edge", () => kerbStoneTexture(EDGE_PAINTS)),
      bumpMap: sharedPicture("kerb-bump", kerbBumpTexture),
      bumpScale: 1.2,
      roughness: 0.62,
    }),
    edgePlain: new THREE.MeshStandardMaterial({
      map: sharedPicture("kerb-edge", () => kerbStoneTexture(EDGE_PAINTS)),
      roughness: 0.62,
    }),

    green: new THREE.MeshStandardMaterial({
      color: GREEN,
      roughness: 0.95,
    }),
    under: new THREE.MeshBasicMaterial({
      color: "#000000",
      map: sharedPicture("floor-shadow", floorShadowTexture),
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    }),
  };
  return finishes;
}

export function TableTop({
  tier,
  plain,
  engraved,
  onDoubleClick,
}: {
  tier: BoardTier;
  /**
   * The board's top as one plain sheet: shown only when the paint could not
   * be laid as shapes. `map` is the drawing as a picture, if it could be had.
   */
  plain: { map: THREE.Texture | null } | null;
  /** A school's logo engraved on the plates: every seat gets one then. */
  engraved: THREE.Texture | null;
  /** A double tap on the table (the view backs off to all of it). */
  onDoubleClick?: (event: ThreeEvent<MouseEvent>) => void;
}) {
  const shadows = tier === "high";
  const wood = woodworkShapes();
  const parts = raisedParts();
  const f = tableFinishes();
  return (
    // Everything here is shared by every table: none of it is freed when a
    // table goes.
    <group dispose={null} onDoubleClick={onDoubleClick}>
      {/* The classroom floor, far below. The sun's shadow picture is fitted
          to the part of the board in view, which the floor is mostly
          outside: the table's shadow on it is painted instead. */}
      <mesh
        position={[CX, -62, CZ]}
        rotation-x={-Math.PI / 2}
        material={f.floor}
      >
        <planeGeometry args={[2400, 2400]} />
      </mesh>
      {/* The table: a varnished top, an apron under it and four tapered
          legs. Nothing under the frame throws a shadow on anything but the
          floor, so none of it is drawn into the shadow picture. */}
      <mesh
        geometry={wood.slab}
        material={f.varnished}
        position={[CX, -2.52, CZ]}
        receiveShadow={shadows}
      />
      <mesh
        // Thrown a little way off by the sun, as the cars' shadows are.
        position={[
          CX - SUN_OFFSET.x * FLOOR_SHADOW_SHIFT,
          -61.8,
          CZ - SUN_OFFSET.z * FLOOR_SHADOW_SHIFT,
        ]}
        rotation-x={-Math.PI / 2}
        material={f.under}
      >
        <planeGeometry
          args={[(HX * 2) / FLOOR_SHADOW_CORE, (HZ * 2) / FLOOR_SHADOW_CORE]}
        />
      </mesh>
      {APRONS.map(([x, z, w, d], i) => (
        <mesh
          key={`apron-${i}`}
          position={[CX + x, -10.5, CZ + z]}
          material={f.legWood}
          receiveShadow={shadows}
        >
          <boxGeometry args={[w, 11, d]} />
        </mesh>
      ))}
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <mesh
            key={`leg-${sx}-${sz}`}
            geometry={wood.leg}
            material={f.legWood}
            position={[CX + sx * (HX - 11), -33.5, CZ + sz * (HZ - 11)]}
            receiveShadow={shadows}
          />
        )),
      )}

      {/* The pale frame round the board, with a brass plate on each side. */}
      {BARS.map(([x, z, shape, turned], i) => (
        <mesh
          key={`bar-${i}`}
          geometry={wood.bars[shape]}
          material={f.beech}
          position={[x, 1, z]}
          rotation-y={turned ? Math.PI / 2 : 0}
          castShadow={shadows}
          receiveShadow={shadows}
        />
      ))}
      <Plates engraved={engraved} plate={wood.plate} shadows={shadows} />

      {/* The board's top, as one plain sheet under the paint. */}
      {plain && (
        <mesh
          position={[CX, 0, CZ]}
          rotation-x={-Math.PI / 2}
          receiveShadow={shadows}
        >
          <planeGeometry args={[BOARD_W, BOARD_H]} />
          <meshStandardMaterial
            dispose={null}
            color={plain.map ? "#ffffff" : COLORS.asphalt}
            map={plain.map}
            roughness={0.95}
            envMapIntensity={0.4}
          />
        </mesh>
      )}

      {/* Raised from it: yellow kerbs at the junctions, the green central
          reserve with a yellow cap at each end, and the island. */}
      {parts.kerbs.map((geometry, i) => (
        <mesh
          key={`kerb-${i}`}
          geometry={geometry}
          material={tier === "high" ? f.kerb : f.kerbPlain}
          castShadow={shadows}
          receiveShadow={shadows}
        />
      ))}
      {/* Small white and black kerbs edging every patch of grass and the
          reserves' long sides, so the road's edge is plain to see. */}
      {parts.edges ? (
        <mesh
          geometry={parts.edges}
          material={tier === "high" ? f.edge : f.edgePlain}
          receiveShadow={shadows}
        />
      ) : null}
      {/* The greens wear the board's turf, in their own darker green; plain
          when the board is one picture. */}
      {parts.greens.map((geometry, i) =>
        plain ? (
          <mesh
            key={`green-${i}`}
            geometry={geometry}
            material={f.green}
            castShadow={shadows}
            receiveShadow={shadows}
          />
        ) : (
          <mesh
            key={`green-${i}`}
            geometry={geometry}
            castShadow={shadows}
            receiveShadow={shadows}
          >
            <RaisedTurf colour={GREEN} relief={shadows} />
          </mesh>
        ),
      )}
    </group>
  );
}

/** The brass plates: plain, or engraved with a school's logo. */
function Plates({
  engraved,
  plate,
  shadows,
}: {
  engraved: THREE.Texture | null;
  plate: THREE.BufferGeometry;
  shadows: boolean;
}) {
  const map = engraved ?? sharedPicture("plate", plateTexture);
  return (
    <>
      {PLATE_SPOTS.map(([x, z, turn], i) => (
        <mesh
          key={`plate-${i}`}
          geometry={plate}
          position={[x, 2.13, z]}
          rotation-y={turn}
          // Only the near (south) plate shows, unless a school sponsors the
          // board: then every seat gets one, with the school's logo on it.
          visible={i === 0 || engraved !== null}
          scale-x={engraved ? PLATE.sponsoredWidth / PLATE.width : 1}
          receiveShadow={shadows}
        >
          <meshStandardMaterial
            dispose={null}
            map={map}
            metalness={0.85}
            roughness={0.32}
          />
        </mesh>
      ))}
    </>
  );
}

/** The loaded `<img>` of a texture, to draw the logo from. */
function imageOf(texture: THREE.Texture): HTMLImageElement | null {
  const image: unknown = texture.image;
  return typeof HTMLImageElement !== "undefined" &&
    image instanceof HTMLImageElement
    ? image
    : null;
}

/**
 * The school's logo, once it has loaded: engraved on the plates (through
 * `onEngraved`) and painted pale in its green field, like old board paint,
 * so it never competes with the road markings. Reads upright from the
 * south side of the table.
 */
export function SchoolBrass({
  logoUrl,
  onEngraved,
  onShown,
}: {
  logoUrl: string;
  onEngraved: (plate: THREE.Texture | null) => void;
  onShown?: () => void;
}) {
  const logo = useSturdyTexture(logoUrl, { anisotropy: 16 });
  const plate = React.useMemo(() => {
    const image = imageOf(logo);
    return image ? sponsoredPlate(image) : null;
  }, [logo]);
  const engrave = React.useRef(onEngraved);
  engrave.current = onEngraved;
  const shown = React.useRef(onShown);
  shown.current = onShown;
  React.useEffect(() => {
    engrave.current(plate);
    shown.current?.();
    return () => {
      engrave.current(null);
      plate?.dispose();
    };
  }, [plate]);

  const spot = sponsorSpot();
  const w = spot.x1 - spot.x0;
  const h = spot.z1 - spot.z0;
  const image = imageOf(logo);
  const lw = image?.width ?? 1;
  const lh = image?.height ?? 1;
  // Fit the logo inside the spot, keeping its shape.
  const k = Math.min(w / lw, h / lh);
  return (
    <mesh
      rotation-x={-Math.PI / 2}
      position={[(spot.x0 + spot.x1) / 2, 0.04, (spot.z0 + spot.z1) / 2]}
      renderOrder={2}
      receiveShadow
    >
      <planeGeometry args={[lw * k, lh * k]} />
      <meshStandardMaterial
        // The logo is the school's, shared through the cache.
        dispose={null}
        map={logo}
        color={SPONSOR_PAINT.color}
        transparent
        opacity={SPONSOR_PAINT.opacity}
        depthWrite={false}
        roughness={0.9}
        polygonOffset
        polygonOffsetFactor={-2}
        polygonOffsetUnits={-2}
      />
    </mesh>
  );
}
