/**
 * The class's board in 3D: the Model Town Board's own table, cars and
 * school paint (`@workspace/board-3d`, shared with the main site), with the
 * class on it: the driven car in the school's livery, the instructor's
 * pieces, the drawings, labels, the referee's calls and the pointer.
 *
 * Input is not the canvas's: the board (`class-board.tsx`) takes every
 * pointer and turns it into board metres with `camera-3d.ts`. The camera
 * is a box of board kept in a ref, read every frame here; the canvas draws
 * only when something changes (`frameloop="demand"`), and the board calls
 * `onReady`'s `invalidate` when the camera moves.
 */
import { Html } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { FlatInk } from "@workspace/board-3d/props/flat-ink";
import {
  Cone,
  HazardLights,
  Pedestrian,
  WarningTriangle,
} from "@workspace/board-3d/props/road-props";
import type { BoardTier } from "@workspace/board-3d/quality";
import type { Sponsor } from "@workspace/board-3d/school";
import { BoardCar, type RoofArt } from "@workspace/board-3d/table/board-car";
import { BoardStage, type SunAt } from "@workspace/board-3d/table/board-stage";
import {
  BLOCKED,
  Edge,
  Highlight,
  type HighlightLook,
  HOVERED,
  PICKED,
} from "@workspace/board-3d/table/highlight";
import { Quietly } from "@workspace/board-3d/table/quietly";
import { BOARD_CARS, type BoardCarId } from "@workspace/board-core/cars";
import { faultName } from "@workspace/board-core/fault-names";
import type {
  Piece,
  PieceKind,
  Point,
  Pose2,
  Stroke,
} from "@workspace/live-protocol/board";
import {
  DEFAULT_MODEL,
  DRIVEN,
  FINISH_LINE,
  pieceSize,
} from "@workspace/live-protocol/footprint";
import type { Camera } from "@workspace/live-protocol/room";
import {
  memo,
  type RefObject,
  Suspense,
  useEffect,
  useMemo,
  useRef,
} from "react";
import * as THREE from "three";

import {
  arrowHeadPoints,
  CAR_PAINT,
  FINISH,
  headingAt,
  INK_PAINT,
  parkedCar,
  pieceName,
  SCHOOL_CAR,
  strokeOutline,
} from "~/lib/class/board-view";
import { FOV, rigFor } from "~/lib/class/camera-3d";
import { colourOf } from "~/lib/class/presence";
import { useClass, useClassStore } from "~/lib/class/store";

import { ExerciseTags } from "./exercise-tags";
import { Presence } from "./presence-3d";

/** What the board keeps in refs and the table reads every frame. */
export type ViewRefs = {
  /** The camera now, its lean and turn included (eased by the board). */
  cam: RefObject<Camera>;
  aspect: RefObject<number>;
};

/** A piece dragged on this screen: `blocked` when it has nowhere to go. */
type Ghost = { id: string; pose: Pose2; blocked: boolean };
type Drop = {
  kind: PieceKind;
  colour: string;
  model: BoardCarId;
  pose: Pose2;
  blocked: boolean;
};

/** The car a class drives, and the one the school's paint is asked for. */
const CLASS_CAR: BoardCarId = "saloon";

const srcOf = (id: BoardCarId) =>
  (BOARD_CARS.find((c) => c.id === id) ?? BOARD_CARS[0]).src;

/** The model a school's car is: its saloon if it paints one, else its first. */
function schoolCar(school: Sponsor | null): BoardCarId {
  const cars = Object.keys(school?.livery?.cars ?? {}) as BoardCarId[];
  return cars.includes(CLASS_CAR) ? CLASS_CAR : (cars[0] ?? CLASS_CAR);
}

/**
 * A school's paint and roof board for a car (its own car if none is
 * asked), at the tier's size: plain in its colour where it paints no such
 * vehicle.
 */
function schoolLook(
  school: Sponsor | null,
  tier: BoardTier,
  model: BoardCarId = schoolCar(school),
) {
  const car = model;
  const paint = school?.livery?.cars[car];
  const roof: RoofArt | null = school?.topBoard
    ? { spec: school.topBoard, src: school.topBoard.src }
    : null;
  return {
    model: srcOf(car),
    base: school?.livery?.base ?? school?.colors.paint ?? CAR_PAINT.white!,
    wrap: paint ? (tier === "high" ? paint.hi : paint.lo) : null,
    roof,
  };
}

export function ClassTable({
  view,
  school,
  tier,
  ghost,
  stroke,
  labelGhost,
  drop,
  onReady,
}: {
  view: ViewRefs;
  school: Sponsor | null;
  tier: BoardTier;
  /** A piece being dragged here, drawn where it would land. */
  ghost: Ghost | null;
  /** The stroke being drawn on this screen, before it is sent. */
  stroke: { points: Point[]; arrow: boolean } | null;
  /** A label being dragged here. */
  labelGhost: { id: string; at: Point } | null;
  /** A piece being dragged from the menu, where it would land. */
  drop: Drop | null;
  /** The canvas is up: how to ask it for a frame. */
  onReady: (invalidate: () => void) => void;
}) {
  const high = tier === "high";
  return (
    <Canvas
      // Never recorded by session replay (owner, 2026-12-09: 3D is not
      // recorded).
      className="ph-no-capture"
      shadows={high ? { type: THREE.PCFShadowMap } : false}
      // Sharp on a computer: at least 1.5 times its pixels, twice on a
      // sharp screen (it draws only when something changes). A phone or
      // tablet up to 1.75: drawn at less, a 3x screen stretches the board
      // and it goes soft (owner, 2026-12-21: "blurry and pixelated").
      dpr={
        high ? Math.min(2, Math.max(1.5, window.devicePixelRatio)) : [1, 1.75]
      }
      frameloop="demand"
      camera={{ fov: FOV, near: 2, far: 3000, position: [0, 200, 120] }}
      gl={{
        // Smoothed edges on every screen (MSAA): lane lines and car
        // outlines step visibly even at 2 pixels per CSS pixel. Phones'
        // tiled chips smooth almost for free.
        antialias: true,
        alpha: false,
        powerPreference: "high-performance",
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: high ? 0.8 : 0.95,
      }}
      style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
    >
      <Rig view={view} onReady={onReady} />
      <Scene
        view={view}
        school={school}
        tier={tier}
        ghost={ghost}
        stroke={stroke}
        labelGhost={labelGhost}
        drop={drop}
      />
    </Canvas>
  );
}

/** The camera, from the board's box every frame; a frame whenever the class changes. */
function Rig({
  view,
  onReady,
}: {
  view: ViewRefs;
  onReady: (invalidate: () => void) => void;
}) {
  const invalidate = useThree((s) => s.invalidate);
  const store = useClassStore();
  useEffect(() => {
    onReady(invalidate);
    invalidate();
  }, [invalidate, onReady]);
  useEffect(() => store.subscribe(() => invalidate()), [store, invalidate]);
  useFrame(({ camera }) => {
    const rig = rigFor(view.cam.current, view.aspect.current);
    camera.position.set(...rig.position);
    camera.up.set(...rig.up);
    camera.lookAt(...rig.target);
  }, -2);
  return null;
}

function Scene({
  view,
  school,
  tier,
  ghost,
  stroke,
  labelGhost,
  drop,
}: {
  view: ViewRefs;
  school: Sponsor | null;
  tier: BoardTier;
  ghost: Ghost | null;
  stroke: { points: Point[]; arrow: boolean } | null;
  labelGhost: { id: string; at: Point } | null;
  drop: Drop | null;
}) {
  const sunAt = useRef<SunAt>({ x: 0, z: 0, span: 120 });
  useFrame(() => {
    const c = view.cam.current;
    sunAt.current = { x: c.x, z: c.z, span: Math.max(c.w, c.h) };
  }, -2);
  return (
    <BoardStage tier={tier} school={school} sunAt={sunAt}>
      <Marks />
      <ExerciseTags />
      <Finish ghost={ghost?.id === FINISH ? ghost : null} />
      <Ink />
      <LiveInk stroke={stroke} />
      <Pieces ghost={ghost} school={school} tier={tier} />
      {drop ? (
        <PieceMesh
          piece={{
            id: "drop",
            kind: drop.kind,
            colour: drop.colour,
            model: drop.model,
            pose: drop.pose,
            locked: false,
            by: "",
          }}
          pose={drop.pose}
          selected
          placing
          blocked={drop.blocked}
          snap
          school={school}
          tier={tier}
        />
      ) : null}
      <DrivenCar
        school={school}
        tier={tier}
        ghost={ghost?.id === SCHOOL_CAR ? ghost : null}
      />
      <OrderMark />
      <Labels ghost={labelGhost} />
      <Faults />
      <Presence view={view} />
    </BoardStage>
  );
}

// ---- drawings ---------------------------------------------------------------

const StrokeMesh = memo(function StrokeMesh({
  stroke,
  live = false,
}: {
  stroke: Pick<Stroke, "points" | "width" | "colour" | "arrow">;
  live?: boolean;
}) {
  const outlines = useMemo(() => {
    const body = strokeOutline(stroke.points, stroke.width, live);
    const head = stroke.arrow
      ? arrowHeadPoints(stroke.points, stroke.width)
      : null;
    return head ? [body, head] : [body];
  }, [stroke.points, stroke.width, stroke.arrow, live]);
  return (
    <FlatInk
      outlines={outlines}
      colour={INK_PAINT[stroke.colour]}
      opacity={live ? 0.75 : 0.92}
    />
  );
});

const Ink = memo(function Ink() {
  const ink = useClass((s) => s.room.board.ink);
  return (
    <>
      {ink.map((stroke) => (
        <StrokeMesh key={stroke.id} stroke={stroke} />
      ))}
    </>
  );
});

function LiveInk({
  stroke,
}: {
  stroke: { points: Point[]; arrow: boolean } | null;
}) {
  const colour = useClass((s) => s.ink);
  const width = useClass((s) => s.width);
  if (!stroke || stroke.points.length < 1) return null;
  return (
    <StrokeMesh
      live
      stroke={{
        points: stroke.points.flatMap((p) => [p.x, p.z]),
        width,
        colour,
        arrow: stroke.arrow && stroke.points.length > 3,
      }}
    />
  );
}

// ---- the start and the finish ----------------------------------------------------

const CHEQUER = (() => {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  for (let y = 0; y < 4; y += 1) {
    for (let x = 0; x < 4; x += 1) {
      ctx.fillStyle = (x + y) % 2 ? "#fafafa" : "#0b0d12";
      ctx.fillRect(x * 16, y * 16, 16, 16);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
})();

/** A box's outline as a thin frame, for the start's bay. */
function frame(w: number, h: number, t: number): [number, number][][] {
  const x = w / 2;
  const z = h / 2;
  return [
    [
      [-x, -z],
      [x, -z],
      [x, -z + t],
      [-x, -z + t],
    ],
    [
      [-x, z - t],
      [x, z - t],
      [x, z],
      [-x, z],
    ],
    [
      [-x, -z],
      [-x + t, -z],
      [-x + t, z],
      [-x, z],
    ],
    [
      [x - t, -z],
      [x, -z],
      [x, z],
      [x - t, z],
    ],
  ];
}

const START_ARROW: [number, number][] = [
  [0, -1.6],
  [1, -0.2],
  [0.35, -0.2],
  [0.35, 1.4],
  [-0.35, 1.4],
  [-0.35, -0.2],
  [-1, -0.2],
];

const Marks = memo(function Marks() {
  const start = useClass((s) => s.room.board.start);
  const startShapes = useMemo(() => [...frame(2.8, 5.4, 0.3), START_ARROW], []);
  return (
    <>
      {start ? (
        <group position={[start.x, 0, start.z]} rotation-y={-start.heading}>
          <FlatInk outlines={startShapes} colour="#1e8449" />
        </group>
      ) : null}
    </>
  );
});

/** A picked thing's outline: blocked, picked, under the mouse, or none. */
function lookOf(
  picked: boolean,
  hovered: boolean,
  blocked = false,
): HighlightLook | null {
  if (blocked) return BLOCKED;
  if (picked) return PICKED;
  return hovered ? HOVERED : null;
}

const FINISH_BAR = new THREE.BoxGeometry(
  FINISH_LINE.width,
  0.04,
  FINISH_LINE.depth,
);
const POLE = new THREE.CylinderGeometry(0.06, 0.06, 2.4, 10);
const FLAG = new THREE.BoxGeometry(1.1, 0.7, 0.02);
const POLE_PAINT = new THREE.MeshStandardMaterial({
  color: "#e9e7e2",
  roughness: 0.5,
});

/**
 * The finish: a chequered line across the lane it is on, and a flag on a
 * pole at its side, so it reads from any seat. The instructor drags it, or
 * picks it to take it off.
 */
const Finish = memo(function Finish({
  ghost,
}: {
  ghost: { pose: Pose2; blocked: boolean } | null;
}) {
  const finish = useClass((s) => s.room.board.finish);
  const look = useClass((s) =>
    lookOf(s.selected === FINISH, s.hovered === FINISH),
  );
  const paint = useMemo(
    () =>
      CHEQUER
        ? new THREE.MeshStandardMaterial({ map: CHEQUER, roughness: 0.8 })
        : POLE_PAINT,
    [],
  );
  const at = ghost?.pose ?? finish;
  if (!at || !CHEQUER) return null;
  const heading = headingAt(at.x, at.z);
  return (
    <Highlight.Provider value={look}>
      <group position={[at.x, 0, at.z]} rotation-y={-heading}>
        {look === PICKED ? (
          <Brackets length={FINISH_LINE.depth} width={FINISH_LINE.width} />
        ) : null}
        <mesh
          geometry={FINISH_BAR}
          material={paint}
          position-y={0.03}
          receiveShadow
          dispose={null}
        >
          <Edge />
        </mesh>
        <group position={[FINISH_LINE.width / 2 + 0.25, 0, 0]}>
          <mesh
            geometry={POLE}
            material={POLE_PAINT}
            position-y={1.2}
            castShadow
            dispose={null}
          >
            <Edge />
          </mesh>
          <mesh
            geometry={FLAG}
            material={paint}
            position={[0.58, 2.05, 0]}
            castShadow
            dispose={null}
          >
            <Edge />
          </mesh>
        </group>
      </group>
    </Highlight.Provider>
  );
});

// ---- pieces -----------------------------------------------------------------------

/** A piece's paint: a fleet colour, or the school's own. */
function pieceLook(
  piece: Piece,
  school: Sponsor | null,
  tier: BoardTier,
): {
  model: string;
  base: string;
  wrap: string | null;
  roof: RoofArt | null;
} {
  const model = piece.model ?? DEFAULT_MODEL;
  if (piece.colour === "school" && school) {
    return schoolLook(school, tier, model);
  }
  return {
    model: srcOf(model),
    base: CAR_PAINT[piece.colour] ?? CAR_PAINT.blue!,
    wrap: null,
    roof: null,
  };
}

const plateOf = (id: string) =>
  `KD${String.fromCharCode(65 + (id.charCodeAt(0) % 26))} ${String(
    100 + ((id.charCodeAt(1) * 7 + id.charCodeAt(2)) % 900),
  )}${String.fromCharCode(65 + (id.charCodeAt(3) % 26))}`;

const Pieces = memo(function Pieces({
  ghost,
  school,
  tier,
}: {
  ghost: Ghost | null;
  school: Sponsor | null;
  tier: BoardTier;
}) {
  const pieces = useClass((s) => s.room.board.pieces);
  const selected = useClass((s) => s.selected);
  const group = useClass((s) => s.group);
  const hovered = useClass((s) => s.hovered);
  // What the people teaching have picked, in their colour, for everyone.
  const taughtKey = useClass((s) =>
    Object.entries(s.room.cursors)
      .filter(([id, c]) => id !== s.me && c.picked)
      .map(([id, c]) => `${c.picked}=${colourOf(s.room, id)}`)
      .join(","),
  );
  const taught = useMemo(
    () =>
      new Map(
        taughtKey
          ? taughtKey.split(",").map((kv) => kv.split("=") as [string, string])
          : [],
      ),
    [taughtKey],
  );
  // Shoved by this screen's own drive: drawn where its physics has them.
  const shoved = useClass((s) => s.shoved);
  // What was there when the board came: only pieces put down after it pop.
  const known = useRef<Set<string> | null>(null);
  known.current ??= new Set(pieces.map((p) => p.id));
  const seen = known.current;
  return (
    <>
      {pieces.map((piece) => (
        <PieceMesh
          key={piece.id}
          piece={piece}
          pose={
            ghost?.id === piece.id
              ? ghost.pose
              : (shoved?.[piece.id] ?? piece.pose)
          }
          selected={selected === piece.id || group.includes(piece.id)}
          hovered={hovered === piece.id}
          taught={taught.get(piece.id) ?? null}
          pop={!seen.has(piece.id)}
          blocked={ghost?.id === piece.id && ghost.blocked}
          placing={ghost?.id === piece.id}
          snap={ghost?.id === piece.id || Boolean(shoved?.[piece.id])}
          school={school}
          tier={tier}
        />
      ))}
    </>
  );
});

const PIN = new THREE.CylinderGeometry(0.35, 0.35, 0.12, 20);
const PIN_PAINT = new THREE.MeshStandardMaterial({ color: "#0b0d12" });

const PieceMesh = memo(function PieceMesh({
  piece,
  pose,
  selected,
  hovered = false,
  blocked = false,
  snap = false,
  pop = false,
  placing = false,
  taught = null,
  school,
  tier,
}: {
  piece: Piece;
  pose: Pose2;
  selected: boolean;
  /** Picked by someone teaching: their colour, under it. */
  taught?: string | null;
  /** Just put down: it lands with a small bounce. */
  pop?: boolean;
  /** Under the mouse, and can be picked. */
  hovered?: boolean;
  /** Nowhere for it here: a red ring. */
  blocked?: boolean;
  /** Drawn at `pose` at once (dragged, or shoved by this screen). */
  snap?: boolean;
  /** Being put down or dragged: its footprint shows, green or red. */
  placing?: boolean;
  school: Sponsor | null;
  tier: BoardTier;
}) {
  const simple = tier !== "high";
  const vehicle =
    piece.kind === "car" ||
    piece.kind === "flipped-car" ||
    piece.kind === "broken-down";
  const look = vehicle ? pieceLook(piece, school, tier) : null;
  const group = useGlide(pose, snap);
  const body = useLanding(pop);
  const size = pieceSize(piece);
  return (
    <Highlight.Provider value={lookOf(selected, hovered, blocked)}>
      <group ref={group}>
        {placing ? (
          <Footprint
            length={size.length}
            width={size.width}
            blocked={blocked}
          />
        ) : null}
        {(selected || hovered) && !placing ? (
          <Glow
            length={size.length}
            width={size.width}
            strong={selected}
            blocked={blocked}
          />
        ) : taught && !placing ? (
          <Glow
            length={size.length}
            width={size.width}
            strong
            blocked={false}
            colour={taught}
          />
        ) : null}
        {selected || blocked ? (
          <Brackets length={size.length} width={size.width} blocked={blocked} />
        ) : null}
        {hovered && !selected && !placing ? (
          <NameTag
            name={pieceName(piece.kind, piece.model)}
            height={vehicle ? 2.6 : 1.6}
          />
        ) : null}
        <group ref={body}>
          {look ? (
            <Quietly>
              <Suspense fallback={null}>
                <BoardCar
                  model={look.model}
                  base={look.base}
                  wrap={look.wrap}
                  roof={look.roof}
                  plate={plateOf(piece.id)}
                  simple={simple}
                  flipped={piece.kind === "flipped-car"}
                />
              </Suspense>
            </Quietly>
          ) : null}
          {piece.kind === "broken-down" ? <HazardLights /> : null}
          {piece.kind === "cone" ? <Cone /> : null}
          {piece.kind === "triangle" ? <WarningTriangle /> : null}
          {piece.kind === "pedestrian" ? <Pedestrian /> : null}

          {piece.locked ? (
            <mesh
              geometry={PIN}
              material={PIN_PAINT}
              position-y={vehicle ? 1.9 : 1.2}
              dispose={null}
            />
          ) : null}
        </group>
      </group>
    </Highlight.Provider>
  );
});

/**
 * A piece's group, moved to `pose`: at once when `snap` (or when it jumps
 * across the board), otherwise eased there, so a piece someone else's
 * drive shoved glides between the poses that come 20 times a second.
 */
function useGlide(pose: Pose2, snap: boolean) {
  const group = useRef<THREE.Group>(null);
  const placed = useRef(false);
  const invalidate = useThree((s) => s.invalidate);
  const target = useRef(pose);
  target.current = pose;
  useEffect(() => {
    const g = group.current;
    if (!g) return;
    const far =
      Math.hypot(pose.x - g.position.x, pose.z - g.position.z) > GLIDE_FAR;
    if (snap || far || !placed.current) {
      g.position.set(pose.x, 0, pose.z);
      g.rotation.y = -pose.heading;
      placed.current = true;
    }
    invalidate();
  }, [pose, snap, invalidate]);
  useFrame((_, dt) => {
    const g = group.current;
    if (!g) return;
    const to = target.current;
    const dx = to.x - g.position.x;
    const dz = to.z - g.position.z;
    let turn = -to.heading - g.rotation.y;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    if (Math.hypot(dx, dz) < 0.005 && Math.abs(turn) < 0.002) return;
    const k = 1 - Math.exp(-dt * CATCH_UP);
    g.position.x += dx * k;
    g.position.z += dz * k;
    g.rotation.y += turn * k;
    invalidate();
  });
  return group;
}

/** Further than this, a piece is put in its new place, not eased there. */
const GLIDE_FAR = 4;

/** Just put down: from a little small, past its size and back, in 0.28 s. */
function useLanding(pop: boolean) {
  const body = useRef<THREE.Group>(null);
  const born = useRef(pop ? performance.now() : 0);
  const invalidate = useThree((s) => s.invalidate);
  useFrame(() => {
    const g = body.current;
    if (!g || !born.current) return;
    const t = (performance.now() - born.current) / LANDING_MS;
    if (t >= 1 || reducedMotion()) {
      g.scale.setScalar(1);
      born.current = 0;
    } else {
      // Eased out with a little overshoot (back-out).
      const k = 1.7;
      const u = t - 1;
      g.scale.setScalar(0.7 + 0.3 * (1 + (k + 1) * u ** 3 + k * u ** 2));
    }
    invalidate();
  });
  return body;
}

const LANDING_MS = 280;

const reducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const BRACKET = new THREE.BoxGeometry(1, 0.04, 1);
const BRACKET_PAINT = new THREE.MeshBasicMaterial({
  color: "#1fb6c1",
  toneMapped: false,
});
const BRACKET_BLOCKED = new THREE.MeshBasicMaterial({
  color: "#e5243b",
  toneMapped: false,
});

const PLATE = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

/** A soft round light, bright in the middle and gone at the edge. */
function glowTexture(): THREE.Texture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext("2d")!;
  const fill = g.createRadialGradient(
    size / 2,
    size / 2,
    0,
    size / 2,
    size / 2,
    size / 2,
  );
  fill.addColorStop(0, "rgba(255,255,255,0.9)");
  fill.addColorStop(0.55, "rgba(255,255,255,0.55)");
  fill.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = fill;
  g.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

let glowMap: THREE.Texture | null = null;
const glowPaint = new Map<string, THREE.MeshBasicMaterial>();

function glowMaterial(colour: string, opacity: number) {
  const key = `${colour}:${opacity}`;
  let paint = glowPaint.get(key);
  if (!paint) {
    glowMap ??= glowTexture();
    paint = new THREE.MeshBasicMaterial({
      color: colour,
      map: glowMap,
      transparent: true,
      opacity,
      depthWrite: false,
      toneMapped: false,
    });
    glowPaint.set(key, paint);
  }
  return paint;
}

/**
 * The light on the road under something hovered or picked, a strategy
 * game's mark for a unit under the mouse: faint when hovered, strong when
 * picked, red where it cannot be.
 */
function Glow({
  length,
  width,
  strong,
  blocked,
  colour = "#1fb6c1",
}: {
  length: number;
  width: number;
  strong: boolean;
  blocked: boolean;
  /** Whose pick it shows: this screen's is route cyan. */
  colour?: string;
}) {
  const paint = blocked
    ? glowMaterial("#e5243b", 0.8)
    : glowMaterial(colour, strong ? 0.85 : 0.45);
  return (
    <mesh
      geometry={PLATE}
      material={paint}
      position-y={0.04}
      scale={[width + 2.4, 1, length + 2.4]}
      renderOrder={1}
      dispose={null}
    />
  );
}

/** The name over something under the mouse. */
function NameTag({ name, height }: { name: string; height: number }) {
  return (
    <Html
      position={[0, height, 0]}
      center
      zIndexRange={[20, 0]}
      style={{ pointerEvents: "none" }}
    >
      <span className="rounded-[4px] bg-[#0d0f13]/90 px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-ink shadow-lg ring-1 ring-route-cyan/60">
        {name}
      </span>
    </Html>
  );
}
const PLATE_OK = new THREE.MeshBasicMaterial({
  color: "#34c779",
  transparent: true,
  opacity: 0.6,
  depthWrite: false,
  toneMapped: false,
});
const PLATE_NO = new THREE.MeshBasicMaterial({
  color: "#e5243b",
  transparent: true,
  opacity: 0.55,
  depthWrite: false,
  toneMapped: false,
});

/**
 * The ground a piece would take, under it while it is put down or
 * dragged, as a strategy game shows where a building goes: green where it
 * can go (on the road, with room), red where it cannot (the grass, the
 * strip down the middle, something in the way).
 */
function Footprint({
  length,
  width,
  blocked,
}: {
  length: number;
  width: number;
  blocked: boolean;
}) {
  return (
    <mesh
      geometry={PLATE}
      material={blocked ? PLATE_NO : PLATE_OK}
      position-y={0.05}
      scale={[width + 0.6, 1, length + 0.6]}
      renderOrder={2}
      dispose={null}
    />
  );
}

/**
 * Corner brackets on the road round something picked, a strategy game's
 * mark for "this one": four L shapes just outside its footprint, closing
 * in as it is picked.
 */
function Brackets({
  length,
  width,
  blocked = false,
}: {
  length: number;
  width: number;
  blocked?: boolean;
}) {
  const ref = useRef<THREE.Group>(null);
  const born = useRef(performance.now());
  const invalidate = useThree((s) => s.invalidate);
  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    const t = Math.min(1, (performance.now() - born.current) / 160);
    const k = reducedMotion() ? 1 : 1.25 - 0.25 * (1 - (1 - t) ** 3);
    g.scale.set(k, 1, k);
    if (t < 1) invalidate();
  });
  const half = { x: width / 2 + 0.35, z: length / 2 + 0.35 };
  const arm = Math.max(0.5, Math.min(width, length) * 0.32);
  const bar = 0.14;
  const paint = blocked ? BRACKET_BLOCKED : BRACKET_PAINT;
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const;
  return (
    <group ref={ref} position-y={0.06}>
      {corners.map(([sx, sz]) => (
        <group key={`${sx}${sz}`} position={[sx * half.x, 0, sz * half.z]}>
          <mesh
            geometry={BRACKET}
            material={paint}
            position={[(-sx * arm) / 2, 0, 0]}
            scale={[arm, 1, bar]}
            dispose={null}
          />
          <mesh
            geometry={BRACKET}
            material={paint}
            position={[0, 0, (-sz * arm) / 2]}
            scale={[bar, 1, arm]}
            dispose={null}
          />
        </group>
      ))}
    </group>
  );
}

const RING_GEO = new THREE.RingGeometry(0.85, 1, 40);

/**
 * Where an order sent something: two rings closing on the spot and gone in
 * 0.6 s, on this screen only (the person who gave it).
 */
const OrderMark = memo(function OrderMark() {
  const order = useClass((s) => s.order);
  const inner = useRef<THREE.Mesh>(null);
  const outer = useRef<THREE.Mesh>(null);
  const started = useRef(0);
  const invalidate = useThree((s) => s.invalidate);
  const paint = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: "#1fb6c1",
        transparent: true,
        toneMapped: false,
        depthWrite: false,
      }),
    [],
  );
  useEffect(() => () => paint.dispose(), [paint]);
  useEffect(() => {
    started.current = performance.now();
    invalidate();
  }, [order, invalidate]);
  useFrame(() => {
    if (!order || !inner.current || !outer.current) return;
    const t = (performance.now() - started.current) / 600;
    const live = t < 1;
    inner.current.visible = live;
    outer.current.visible = live;
    if (!live) return;
    const ease = 1 - (1 - t) ** 2;
    inner.current.scale.setScalar(2.2 - 1.6 * ease);
    outer.current.scale.setScalar(3.4 - 2.2 * ease);
    paint.opacity = 0.9 * (1 - t);
    invalidate();
  });
  if (!order) return null;
  return (
    <group position={[order.x, 0.07, order.z]} rotation-x={-Math.PI / 2}>
      <mesh ref={inner} geometry={RING_GEO} material={paint} dispose={null} />
      <mesh ref={outer} geometry={RING_GEO} material={paint} dispose={null} />
    </group>
  );
});

// ---- the driven car ------------------------------------------------------------

/** How quickly someone else's car catches up with its last pose (per second). */
const CATCH_UP = 18;

/**
 * The school's car. Always on the board: driven, or parked where the next
 * drive starts, where the instructor picks it up and puts it (`ghost`
 * while dragged), outlined like a piece.
 */
function DrivenCar({
  school,
  tier,
  ghost,
}: {
  school: Sponsor | null;
  tier: BoardTier;
  ghost: { pose: Pose2; blocked: boolean } | null;
}) {
  const store = useClassStore();
  const group = useRef<THREE.Group>(null);
  const invalidate = useThree((s) => s.invalidate);
  const outline = useClass((s) =>
    lookOf(
      s.selected === SCHOOL_CAR,
      s.hovered === SCHOOL_CAR,
      ghost?.blocked ?? false,
    ),
  );
  const picked = useClass(
    (s) => s.selected === SCHOOL_CAR || Boolean(ghost?.blocked),
  );
  const ghostAt = useRef(ghost);
  ghostAt.current = ghost;
  useEffect(() => invalidate(), [ghost, invalidate]);
  const name = useClass((s) => {
    const holder = s.room.control.holder;
    if (holder === s.me) return "You";
    if (holder) return s.room.people[holder]?.name ?? null;
    return null;
  });
  const look = useMemo(() => schoolLook(school, tier), [school, tier]);
  useFrame((_, dt) => {
    const g = group.current;
    if (!g) return;
    const s = store.getState();
    const mine =
      s.room.control.holder === s.me ||
      (s.hostDriving && s.room.control.holder === null);
    const dragged = ghostAt.current?.pose;
    const pose =
      dragged ??
      (mine ? (s.localCar ?? s.room.car) : (s.room.car ?? s.localCar)) ??
      parkedCar(s.room);
    // Others' cars come 20 times a second: eased in between, so they glide.
    const k = mine || dragged ? 1 : 1 - Math.exp(-dt * CATCH_UP);
    const far = Math.hypot(pose.x - g.position.x, pose.z - g.position.z) > 12;
    const t = far ? 1 : k;
    g.position.x += (pose.x - g.position.x) * t;
    g.position.z += (pose.z - g.position.z) * t;
    let turn = -pose.heading - g.rotation.y;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    g.rotation.y += turn * t;
    if (Math.hypot(pose.x - g.position.x, pose.z - g.position.z) > 0.01) {
      invalidate();
    }
  });
  return (
    <Highlight.Provider value={outline}>
      <group ref={group}>
        {picked ? (
          <Brackets
            length={DRIVEN.length}
            width={DRIVEN.width}
            blocked={ghost?.blocked ?? false}
          />
        ) : null}
        <Quietly>
          <Suspense fallback={null}>
            <BoardCar
              model={look.model}
              base={look.base}
              wrap={look.wrap}
              roof={look.roof}
              plate="KDR 254U"
              simple={tier !== "high"}
            />
          </Suspense>
        </Quietly>
        {name ? (
          <Html position={[0, 3.2, 0]} center zIndexRange={[30, 20]}>
            <span className="pointer-events-none rounded-full bg-rush px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-white shadow">
              {name}
            </span>
          </Html>
        ) : null}
      </group>
    </Highlight.Provider>
  );
}

// ---- labels, calls and the pointer ------------------------------------------------

const Labels = memo(function Labels({
  ghost,
}: {
  ghost: { id: string; at: Point } | null;
}) {
  const labels = useClass((s) => s.room.board.labels);
  return (
    <>
      {labels.map((label) => {
        const at = ghost?.id === label.id ? ghost.at : label;
        return (
          <Html
            key={label.id}
            position={[at.x, 0.3, at.z]}
            center
            zIndexRange={[19, 10]}
          >
            <span
              data-label={label.id}
              className="block cursor-grab rounded-full bg-paper/95 px-1.5 py-0.5 text-sm font-bold whitespace-nowrap text-ink shadow-sm ring-1 ring-ink/10 select-none"
            >
              {label.text}
            </span>
          </Html>
        );
      })}
    </>
  );
});

const FAULT_SHOWN_MS = 5000;
const CALL_RING = new THREE.RingGeometry(2.2, 2.7, 40);

const Faults = memo(function Faults() {
  const faults = useClass((s) => s.room.faults);
  const invalidate = useThree((s) => s.invalidate);
  const now = Date.now();
  const recent = faults.filter((f) => now - f.at < FAULT_SHOWN_MS);
  // A frame when the oldest call should go.
  useEffect(() => {
    if (!recent.length) return;
    const timer = setTimeout(() => invalidate(), FAULT_SHOWN_MS);
    return () => clearTimeout(timer);
  }, [recent.length, invalidate]);
  return (
    <>
      {recent.map((f) => (
        <group key={f.id} position={[f.x, 0, f.z]}>
          <mesh
            geometry={CALL_RING}
            rotation-x={-Math.PI / 2}
            position-y={0.09}
            renderOrder={6}
            dispose={null}
          >
            <meshBasicMaterial
              color={f.serious ? "#e5243b" : "#e6a100"}
              transparent
              depthWrite={false}
            />
          </mesh>
          <Html position={[0, 0.4, 3.6]} center zIndexRange={[29, 20]}>
            <span
              className={
                f.serious
                  ? "pointer-events-none rounded-full bg-rush-deep px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-white shadow"
                  : "pointer-events-none rounded-full bg-ink px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-white shadow"
              }
            >
              {faultName(f.kind)}
            </span>
          </Html>
        </group>
      ))}
    </>
  );
});
