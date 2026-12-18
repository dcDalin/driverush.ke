/**
 * `<Room>`: the classroom round the board's table, built from the layout in
 * `~/lib/board/room`: painted walls with a school's stripe rail, the school's
 * banner on every wall and its posters, a whiteboard, the road-signs chart,
 * windows, a door, a clock, and a few desks.
 *
 * Cheap on purpose, for every phone: flat planes and canvas pictures, two
 * merged meshes for the furniture, nothing casting shadows. The walls are
 * drawn on their inner side only, so from outside the room (where the camera
 * often is, backed off over the table) the near wall is simply not there and
 * never hides the board.
 *
 * A school's pictures load with `useSturdyTexture` (cross-origin, retried)
 * inside their own Suspense: until they come, or if they never do, the
 * frames stay plain. A paid ad's banner hangs where a school's would, only
 * when no school hangs its own (owner, 2026-12-03).
 */
import { useThree } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import {
  CHAIR_BACK,
  DESK_TOP,
  FLOOR_Y,
  FURNITURE,
  METRE,
  onWall,
  ROOM,
  SEAT,
  WALL_ITEMS,
  type WallItem,
  type WallItemKind,
  WALLS,
} from "~/lib/board/room";
import type { Sponsor } from "~/lib/board/school-catalog";
import { useSturdyTexture } from "~/lib/three/use-sturdy-texture";

import { Quietly } from "./quietly";
import { CX, CZ, paintTexture, sharedPicture } from "./shared";

const CHART = "/assets/board/room/signs-chart.webp";
const WALL_H = ROOM.top - FLOOR_Y;

/** The stripe rail along the walls: its height, and its colours with no school. */
const RAIL = { y: 10, h: 8 };
const PLAIN_RAIL = { gold: "#f4a20c", red: "#e3271b" };
type RailColours = { gold: string; red: string };

/** A height on the wall, as a row of the wall picture (top row 0). */
const row = (y: number, px: number) => ((ROOM.top - y) / WALL_H) * px;

/**
 * The wall's paint, one strip 2 m wide repeated along it: cream above, a
 * grey-green dado to 1 m, a dark skirting, and the stripe rail in the
 * school's colours (repainted when the school changes).
 */
function drawWall(ctx: CanvasRenderingContext2D, rail: RailColours) {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  ctx.fillStyle = "#efe7d6";
  ctx.fillRect(0, 0, W, H);
  const dado = row(FLOOR_Y + 1.0 * METRE, H);
  ctx.fillStyle = "#9fb2a2";
  ctx.fillRect(0, dado, W, H - dado);
  // a faint wash, so a big wall is not one flat colour
  const wash = ctx.createLinearGradient(0, 0, 0, H);
  wash.addColorStop(0, "rgba(255,255,255,0.10)");
  wash.addColorStop(1, "rgba(0,0,0,0.08)");
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, W, H);
  // the school's stripe rail
  const r0 = row(RAIL.y + RAIL.h / 2, H);
  const r1 = row(RAIL.y - RAIL.h / 2, H);
  ctx.fillStyle = rail.gold;
  ctx.fillRect(0, r0, W, r1 - r0);
  ctx.fillStyle = rail.red;
  const t = (r1 - r0) / 6;
  ctx.fillRect(0, r0 + t, W, t);
  ctx.fillRect(0, r1 - 2 * t, W, t);
  // skirting
  const skirt = row(FLOOR_Y + 0.1 * METRE, H);
  ctx.fillStyle = "#4a4038";
  ctx.fillRect(0, skirt, W, H - skirt);
}

const whiteboard = () =>
  paintTexture(512, 256, (ctx) => {
    ctx.fillStyle = "#fbfbf8";
    ctx.fillRect(0, 0, 512, 256);
    ctx.lineCap = "round";
    // a teacher's sketch of the roundabout and the lane arrows
    ctx.strokeStyle = "#2a4bc4";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(150, 128, 70, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(150, 128, 18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(150, 10);
    ctx.lineTo(150, 58);
    ctx.moveTo(150, 198);
    ctx.lineTo(150, 246);
    ctx.moveTo(30, 128);
    ctx.lineTo(80, 128);
    ctx.moveTo(220, 128);
    ctx.lineTo(270, 128);
    ctx.stroke();
    ctx.strokeStyle = "#d3352a";
    ctx.lineWidth = 7;
    for (const [x, y] of [
      [330, 70],
      [330, 128],
      [330, 186],
    ] as const) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 120, y);
      ctx.lineTo(x + 100, y - 16);
      ctx.moveTo(x + 120, y);
      ctx.lineTo(x + 100, y + 16);
      ctx.stroke();
    }
  });

const windowPane = () =>
  paintTexture(256, 224, (ctx) => {
    const sky = ctx.createLinearGradient(0, 0, 0, 224);
    sky.addColorStop(0, "#cfe6f7");
    sky.addColorStop(1, "#f4f8f2");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 256, 224);
    ctx.fillStyle = "#f4f1ea";
    ctx.fillRect(124, 0, 8, 224);
    ctx.fillRect(0, 108, 256, 8);
  });

const door = () =>
  paintTexture(128, 288, (ctx) => {
    ctx.fillStyle = "#7a5534";
    ctx.fillRect(0, 0, 128, 288);
    ctx.strokeStyle = "rgba(0,0,0,0.25)";
    ctx.lineWidth = 4;
    ctx.strokeRect(16, 20, 96, 110);
    ctx.strokeRect(16, 150, 96, 120);
    ctx.fillStyle = "#cfd3d8";
    ctx.fillRect(98, 140, 14, 6);
  });

const clockFace = () =>
  paintTexture(128, 128, (ctx) => {
    ctx.clearRect(0, 0, 128, 128);
    ctx.fillStyle = "#26262a";
    ctx.beginPath();
    ctx.arc(64, 64, 63, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fbfbf8";
    ctx.beginPath();
    ctx.arc(64, 64, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#26262a";
    ctx.lineCap = "round";
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.lineWidth = i % 3 ? 2 : 4;
      ctx.beginPath();
      ctx.moveTo(64 + Math.sin(a) * 46, 64 - Math.cos(a) * 46);
      ctx.lineTo(64 + Math.sin(a) * 53, 64 - Math.cos(a) * 53);
      ctx.stroke();
    }
    // ten past ten
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(64, 64);
    ctx.lineTo(64 - 26, 64 - 15);
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(64, 64);
    ctx.lineTo(64 + 30, 64 - 30);
    ctx.stroke();
  });

/** The pictures that never change, painted once for every room. */
const FIXED: Partial<Record<WallItemKind, () => THREE.Texture>> = {
  whiteboard: () => sharedPicture("room-whiteboard", whiteboard),
  window: () => sharedPicture("room-window", windowPane),
  door: () => sharedPicture("room-door", door),
  clock: () => sharedPicture("room-clock", clockFace),
};

/** The frames round the pictures, and the furniture, shared by every room. */
const FRAME_MATERIAL = new THREE.MeshStandardMaterial({
  color: "#2b2a29",
  roughness: 0.6,
});
const WOOD = new THREE.MeshStandardMaterial({
  color: "#b07c4f",
  roughness: 0.7,
});
const METAL = new THREE.MeshStandardMaterial({
  color: "#5b6066",
  roughness: 0.45,
  metalness: 0.5,
});

/** The desks and chairs, merged into a wooden mesh and a metal one. */
function furniture(): {
  wood: THREE.BufferGeometry;
  metal: THREE.BufferGeometry;
} {
  const wood: THREE.BufferGeometry[] = [];
  const metal: THREE.BufferGeometry[] = [];
  const box = (
    list: THREE.BufferGeometry[],
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    turn: number,
    ox: number,
    oz: number,
  ) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(x, y, z);
    g.rotateY(turn);
    g.translate(ox, 0, oz);
    list.push(g);
  };
  for (const f of FURNITURE) {
    const legs = (w: number, d: number, top: number, inset: number) => {
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          box(
            metal,
            2.5,
            top - FLOOR_Y,
            2.5,
            sx * (w / 2 - inset),
            (top + FLOOR_Y) / 2,
            sz * (d / 2 - inset),
            f.turn,
            f.x,
            f.z,
          );
        }
      }
    };
    if (f.kind === "desk") {
      box(wood, f.w, 3, f.d, 0, DESK_TOP - 1.5, 0, f.turn, f.x, f.z);
      legs(f.w, f.d, DESK_TOP - 3, 4);
    } else {
      box(wood, f.w, 3, f.d, 0, SEAT - 1.5, 0, f.turn, f.x, f.z);
      // the back stands on the chair's +z side
      box(
        wood,
        f.w,
        CHAIR_BACK - SEAT - 8,
        2.5,
        0,
        (CHAIR_BACK + SEAT + 8) / 2,
        f.d / 2 - 1.5,
        f.turn,
        f.x,
        f.z,
      );
      legs(f.w, f.d, SEAT - 3, 3);
    }
  }
  const merged = {
    wood: mergeGeometries(wood),
    metal: mergeGeometries(metal),
  };
  for (const g of [...wood, ...metal]) g.dispose();
  return merged;
}

/** Where an item hangs: its spot on the wall, `out` from it into the room. */
function placed(item: WallItem, out: number) {
  const wall = WALLS.find((w) => w.id === item.wall)!;
  const p = onWall(wall, item.along, out);
  return {
    position: [p.x, item.y, p.z] as const,
    rotationY: wall.turn,
  };
}

/** A lit picture that also lights itself a little, so every wall reads. */
function Print({
  map,
  glow = 0.4,
  transparent = false,
}: {
  map: THREE.Texture | null;
  glow?: number;
  transparent?: boolean;
}) {
  return (
    <meshStandardMaterial
      // The picture is shared (painted once, or a school's from the cache):
      // this material never frees it.
      dispose={null}
      map={map}
      color={map ? "#ffffff" : "#f6f6f3"}
      emissive="#ffffff"
      emissiveMap={map}
      emissiveIntensity={map ? glow : 0}
      roughness={0.9}
      metalness={0}
      envMapIntensity={0.3}
      transparent={transparent}
    />
  );
}

/** One thing on a wall, in its frame. */
function Hung({ item, map }: { item: WallItem; map: THREE.Texture | null }) {
  const framed = item.kind !== "clock" && item.kind !== "door";
  const border = item.kind === "banner" ? 2 : 4;
  const frame = placed(item, 0.6);
  const face = placed(item, 1.2);
  return (
    <>
      {framed && (
        <mesh
          position={frame.position}
          rotation-y={frame.rotationY}
          material={FRAME_MATERIAL}
        >
          <planeGeometry args={[item.w + 2 * border, item.h + 2 * border]} />
        </mesh>
      )}
      <mesh position={face.position} rotation-y={face.rotationY}>
        {item.kind === "clock" ? (
          <circleGeometry args={[item.w / 2, 40]} />
        ) : (
          <planeGeometry args={[item.w, item.h]} />
        )}
        {item.kind === "window" ? (
          <meshBasicMaterial dispose={null} map={map} />
        ) : (
          <Print map={map} transparent={item.kind === "clock"} />
        )}
      </mesh>
    </>
  );
}

/** A picture from a school or the site, hung where `kind` hangs. */
function Picture({
  url,
  kind,
  onHung,
}: {
  url: string;
  kind: WallItemKind;
  onHung?: () => void;
}) {
  // The walls are seen at a slant as the close-up turns: filtered as hard
  // as the phone can (three caps it).
  const map = useSturdyTexture(url, { anisotropy: 16 });
  const told = React.useRef(onHung);
  told.current = onHung;
  React.useEffect(() => told.current?.(), [map]);
  return (
    <>
      {WALL_ITEMS.filter((item) => item.kind === kind).map((item, i) => (
        <Hung key={`${kind}-${i}`} item={item} map={map} />
      ))}
    </>
  );
}

/** A slot's pictures, plain until (and unless) its picture arrives. */
function Slot({
  kind,
  url,
  onHung,
}: {
  kind: WallItemKind;
  url: string | null;
  onHung?: () => void;
}) {
  const plain = (
    <>
      {WALL_ITEMS.filter((item) => item.kind === kind).map((item, i) => (
        <Hung key={`${kind}-${i}`} item={item} map={null} />
      ))}
    </>
  );
  if (!url) return plain;
  return (
    <Quietly key={url} fallback={plain}>
      <React.Suspense fallback={plain}>
        <Picture url={url} kind={kind} onHung={onHung} />
      </React.Suspense>
    </Quietly>
  );
}

export function Room({
  school,
  adBanner,
  small,
  onSchoolHung,
  onAdHung,
}: {
  /** The school sponsoring the board, whose room this is. */
  school: Sponsor | null;
  /** A paid ad's banner, where no school hangs its own. */
  adBanner: string | null;
  /** The lighter banner, for phones that struggle. */
  small: boolean;
  /** A school picture went up (for `sponsor_shown`). */
  onSchoolHung?: () => void;
  /** The ad's banner went up (for `promo_shown`). */
  onAdHung?: () => void;
}) {
  const invalidate = useThree((s) => s.invalidate);

  // Walls: inner side only. Every wall's map is a clone of one canvas, so
  // repainting it repaints all. The room owns it, and frees it when it goes.
  const walls = React.useMemo(() => {
    const paint = paintTexture(256, 512, (ctx) => drawWall(ctx, PLAIN_RAIL));
    paint.wrapS = THREE.RepeatWrapping;
    const maps = WALLS.map((wall) => {
      const map = paint.clone();
      map.needsUpdate = true;
      map.repeat.set(wall.length / (2 * METRE), 1);
      return map;
    });
    return { paint, maps };
  }, []);
  React.useEffect(
    () => () => {
      walls.paint.dispose();
      for (const map of walls.maps) map.dispose();
    },
    [walls],
  );
  const rail = school?.room?.rail ?? PLAIN_RAIL;
  React.useEffect(() => {
    const canvas = walls.paint.image as HTMLCanvasElement | undefined;
    const ctx = canvas?.getContext?.("2d");
    if (!ctx) return;
    drawWall(ctx, rail);
    for (const map of walls.maps) map.needsUpdate = true;
    invalidate();
  }, [rail, walls, invalidate]);

  const furnished = React.useMemo(furniture, []);
  React.useEffect(
    () => () => {
      furnished.wood.dispose();
      furnished.metal.dispose();
    },
    [furnished],
  );

  const pics = school?.room ?? null;
  const banner = pics
    ? small
      ? pics.banner.lo
      : pics.banner.hi
    : (adBanner ?? null);

  return (
    <group position={[CX, 0, CZ]}>
      {WALLS.map((wall, i) => (
        <mesh
          key={wall.id}
          position={[wall.x, FLOOR_Y + WALL_H / 2, wall.z]}
          rotation-y={wall.turn}
        >
          <planeGeometry args={[wall.length, WALL_H]} />
          <Print map={walls.maps[i] ?? null} glow={0.35} />
        </mesh>
      ))}

      {WALL_ITEMS.filter((item) => FIXED[item.kind]).map((item, i) => (
        <Hung
          key={`fixed-${i}`}
          item={item}
          map={FIXED[item.kind]?.() ?? null}
        />
      ))}
      <Slot kind="chart" url={CHART} />
      <Slot
        kind="banner"
        url={banner}
        onHung={pics ? onSchoolHung : onAdHung}
      />
      <Slot
        kind="poster-logo"
        url={pics?.posters.logo ?? null}
        onHung={onSchoolHung}
      />
      <Slot
        kind="poster-lessons"
        url={pics?.posters.lessons ?? null}
        onHung={onSchoolHung}
      />

      <mesh geometry={furnished.wood} material={WOOD} dispose={null} />
      <mesh geometry={furnished.metal} material={METAL} dispose={null} />
    </group>
  );
}
