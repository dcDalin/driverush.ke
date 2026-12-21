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
  reserves,
  SPONSOR_PAINT,
  sponsorSpot,
} from "@workspace/board-core/full-board";
import * as React from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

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
  MARGIN,
  plateTexture,
  sharedPicture,
  SUN_OFFSET,
  woodTexture,
} from "./shared";

type Pair = [number, number];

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

/** The raised parts of the board, as shapes: worked out once a page. */
type Raised = { kerbs: THREE.BufferGeometry[]; greens: THREE.BufferGeometry[] };
let raised: Raised | null = null;
function raisedParts(): Raised {
  if (raised) return raised;
  const kerbs: THREE.BufferGeometry[] = [];
  const greens: THREE.BufferGeometry[] = [];
  for (const line of kerbHighlights()) {
    kerbs.push(
      stripGeometry(
        line.map((p): Pair => [p.x, p.z]),
        0.5,
        0.3,
      ),
    );
  }
  for (const r of reserves()) {
    greens.push(raise(roundedRect(r, 0.08, 0.5), 0.26));
    const xa = r.x0 + 0.3;
    const xb = r.x1 - 0.3;
    if (r.z0 > BOUNDS.z0 + 0.1) {
      kerbs.push(
        stripGeometry(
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
        stripGeometry(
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
  kerbs.push(raise(disc(ISLAND_R), 0.3));
  greens.push(raise(disc(ISLAND_R - 0.5), 0.34));
  raised = { kerbs, greens };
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
    kerb: new THREE.MeshStandardMaterial({
      color: COLORS.yellow,
      roughness: 0.42,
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
          material={f.kerb}
          castShadow={shadows}
          receiveShadow={shadows}
        />
      ))}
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
