/**
 * Kenyan roadside buildings, built in the page from real surfaces (Poly
 * Haven's plaster, mabati and shutters, CC0): a duka with its painted
 * walls, a mabati lean-to over the front on timber posts, steel shutters
 * and a hand-painted name board; a two-storey block with a balcony; a
 * small house under a pitched mabati roof. No free model looks like these,
 * and these cost almost nothing to download.
 *
 * The names on the boards are made-up Swahili words, no real business,
 * except one: when the visit's one ad touch is a shop board
 * (`useLessonSceneAd`, free learners only), the first duka or block in the
 * scene carries the ad's picture as its board instead.
 *
 * Everything is JSX: the surfaces' pictures are loaded once and shared
 * (`useSturdyTexture`), each box's texture coordinates are in metres so one
 * picture tiles every wall; geometry and materials common to every copy
 * (the streetlight's, the cone's) are made once here and mounted with
 * `dispose={null}`. What a building makes for itself (its colours, its
 * painted name board) goes when it goes.
 */
import { useThree } from "@react-three/fiber";
import { useSturdyTexture } from "@workspace/board-3d/use-sturdy-texture";
import * as React from "react";
import * as THREE from "three";

import { analytics } from "~/lib/analytics";
import type { BoardTier } from "~/lib/board/quality";
import type { Promo } from "~/lib/promos/types";

import { canvasTexture } from "./canvas-texture";
import { stillData } from "./overlap-watch";
import { adPictureOrNone, useLessonSceneAd } from "./scene-ad";
import { TEXTURES } from "./world-assets.gen";

export type BuildingKind = "duka" | "block" | "house";

/** Wall colours seen on dukas up and down the country. */
const WALLS = [
  "#2fa4a8",
  "#86c98f",
  "#e98b2a",
  "#f0c53a",
  "#4e9bd6",
  "#d9707f",
  "#efe6d2",
] as const;
const BOARDS = [
  { text: "BARAKA GENERAL SHOP", bg: "#f6d43c", fg: "#1c1c1c" },
  { text: "NEEMA HOTEL & BUTCHERY", bg: "#c8231c", fg: "#ffffff" },
  { text: "UPENDO HARDWARE", bg: "#1f5fa8", fg: "#ffffff" },
  { text: "AMANI SALON", bg: "#e95e9f", fg: "#ffffff" },
  { text: "TUMAINI CHEMIST", bg: "#1d8a4a", fg: "#ffffff" },
  { text: "JIRANI MITUMBA", bg: "#f39a1e", fg: "#1c1c1c" },
] as const;

/** A whole-number hash: picks a building's colours the same on server and phone. */
function pick(seed: number, n: number) {
  let h = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) % n;
}

type SurfaceName = "plaster" | "mabati" | "mabati-rust" | "shutter";
type Surface = { map: THREE.Texture; normal: THREE.Texture; metres: number };
const SURFACES: readonly SurfaceName[] = [
  "plaster",
  "mabati",
  "mabati-rust",
  "shutter",
];

/**
 * The buildings' surfaces, loaded once for every building in every scene
 * (the shared cache). They tile: every building's boxes have their texture
 * coordinates in metres (`TiledBox`), so the shared pictures repeat as
 * they are, and no building copies them.
 */
function useSurfaces(): Record<SurfaceName, Surface> {
  const maps = useSturdyTexture(SURFACES.map((n) => TEXTURES[n].colour));
  const normals = useSturdyTexture(
    SURFACES.map((n) => TEXTURES[n].normal!),
    { data: true },
  );
  return React.useMemo(() => {
    const out = {} as Record<SurfaceName, Surface>;
    SURFACES.forEach((n, i) => {
      const map = maps[i]!;
      const normal = normals[i]!;
      // Every user of these surfaces tiles them.
      for (const t of [map, normal]) {
        if (t.wrapS !== THREE.RepeatWrapping) {
          t.wrapS = t.wrapT = THREE.RepeatWrapping;
          t.needsUpdate = true;
        }
      }
      out[n] = { map, normal, metres: TEXTURES[n].metres };
    });
    return out;
  }, [maps, normals]);
}

/** A box whose texture coordinates are in tiles of `metres` (its front's w by h). */
function TiledBox({
  size: [w, h, d],
  surface,
  colour,
  roughness = 0.9,
  metalness = 0,
  side,
  shadows,
  ...props
}: Omit<React.ComponentProps<"mesh">, "args"> & {
  size: [number, number, number];
  surface: Surface;
  colour: string;
  roughness?: number;
  metalness?: number;
  side?: THREE.Side;
  shadows: boolean;
}) {
  const geometry = React.useRef<THREE.BoxGeometry>(null!);
  React.useLayoutEffect(() => {
    const g = geometry.current;
    const uv = g.attributes.uv;
    if (!uv) return;
    // From the box's own 0 to 1 coordinates each time (an effect may run
    // twice), into tiles of the surface's size.
    const own = (g.userData.ownUv ??= Float32Array.from(
      uv.array as ArrayLike<number>,
    )) as Float32Array;
    for (let i = 0; i < uv.count; i += 1) {
      uv.setXY(
        i,
        (own[i * 2]! * w) / surface.metres,
        (own[i * 2 + 1]! * h) / surface.metres,
      );
    }
    uv.needsUpdate = true;
  }, [w, h, d, surface.metres]);
  return (
    <mesh castShadow={shadows} receiveShadow {...props}>
      <boxGeometry ref={geometry} args={[w, h, d]} />
      <meshStandardMaterial
        map={surface.map}
        normalMap={surface.normal}
        color={colour}
        roughness={roughness}
        metalness={metalness}
        side={side}
      />
    </mesh>
  );
}

/** A plain box (a band, a shutter, a post). */
function Box({
  size,
  shadows,
  children,
  ...props
}: Omit<React.ComponentProps<"mesh">, "args"> & {
  size: [number, number, number];
  shadows: boolean;
}) {
  return (
    <mesh castShadow={shadows} receiveShadow {...props}>
      <boxGeometry args={size} />
      {children}
    </mesh>
  );
}

function boardTexture(text: string, bg: string, fg: string) {
  const t = canvasTexture(1024, 160, (ctx, c) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = fg;
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, c.width - 20, c.height - 20);
    ctx.fillStyle = fg;
    ctx.font = "bold 84px Impact, 'Arial Black', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    // Painted by hand: not quite level.
    ctx.save();
    ctx.translate(c.width / 2, c.height / 2 + 4);
    ctx.rotate(-0.006);
    ctx.fillText(text, 0, 0, c.width - 60);
    ctx.restore();
  });
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** A building's own name board, painted for it, and gone with it. */
function NameBoard({
  text,
  bg,
  fg,
  width,
  y,
  z,
}: {
  text: string;
  bg: string;
  fg: string;
  width: number;
  y: number;
  z: number;
}) {
  const map = React.useMemo(() => boardTexture(text, bg, fg), [text, bg, fg]);
  // A texture made here, not loaded: freed here (R3F frees the material).
  React.useEffect(() => () => map.dispose(), [map]);
  return (
    <mesh name="board" position={[0, y, z]}>
      <planeGeometry args={[width, 0.9]} />
      <meshStandardMaterial map={map} roughness={0.8} />
    </mesh>
  );
}

/** Which building holds each scene's shop-board ad: the first to ask. */
const shopBoardHolder = new WeakMap<THREE.Scene, string>();

function claimShopBoard(scene: THREE.Scene, id: string): boolean {
  const holder = shopBoardHolder.get(scene);
  if (holder === undefined) shopBoardHolder.set(scene, id);
  return (holder ?? id) === id;
}

/**
 * The ad this building's name board carries, if the visit's one ad touch
 * is a shop board and this is the scene's first building with a board.
 */
function useShopBoardAd(hasBoard: boolean): Promo | null {
  const ad = useLessonSceneAd();
  const scene = useThree((s) => s.scene);
  const id = React.useId();
  const wanted = hasBoard && ad?.slot === "shop_board";
  React.useEffect(() => {
    if (!wanted) return;
    claimShopBoard(scene, id);
    return () => {
      if (shopBoardHolder.get(scene) === id) shopBoardHolder.delete(scene);
    };
  }, [wanted, scene, id]);
  return wanted && ad.promo.shopBoard && claimShopBoard(scene, id)
    ? ad.promo
    : null;
}

/**
 * One building, its front facing +z (toward the road when the scene
 * turns it: `rotation`), its back-left corner at the origin's left.
 */
export function Building({
  kind,
  seed,
  position,
  rotation = 0,
  tier,
}: {
  kind: BuildingKind;
  seed: number;
  position: [number, number, number];
  rotation?: number;
  tier: BoardTier;
}) {
  const s = useSurfaces();
  const ad = useShopBoardAd(kind !== "house");
  // The scene waits for the ad's picture behind its loader (at most 8 s);
  // without it the duka keeps its painted name.
  const art = React.use(adPictureOrNone(ad?.shopBoard?.src));
  React.useEffect(() => {
    if (!ad || !art) return;
    analytics.promoShown({
      promo: ad.slug,
      place: "shop_board",
      lesson: window.location.pathname,
    });
  }, [ad, art]);
  const shadows = tier === "high";
  const wall = WALLS[pick(seed, WALLS.length)]!;
  const rust = pick(seed + 7, 3) === 0;
  const roofSurface = rust ? s["mabati-rust"] : s.mabati;
  const w = kind === "house" ? 6 : 7 + pick(seed + 1, 3);
  const d = kind === "house" ? 5 : 6;
  const h = kind === "block" ? 6.2 : kind === "house" ? 2.8 : 3.3;
  const front = d / 2 + 0.02;
  const band = React.useMemo(
    () => `#${new THREE.Color(wall).multiplyScalar(0.55).getHexString()}`,
    [wall],
  );
  const gable = React.useMemo(() => {
    const rise = 1.2;
    return new THREE.Shape([
      new THREE.Vector2(-d / 2, 0),
      new THREE.Vector2(d / 2, 0),
      new THREE.Vector2(0, rise),
    ]);
  }, [d]);
  const bays = kind === "house" ? 1 : Math.max(2, Math.floor(w / 2.6));
  const deep = 1.8;
  const board = BOARDS[pick(seed + 3, BOARDS.length)]!;
  return (
    <group
      position={position}
      rotation={[0, rotation, 0]}
      // The walls only: a boda under the lean-to, or a car at the shop's
      // front on the murram, is where people park.
      userData={stillData(
        kind === "house" ? "house" : kind === "block" ? "block" : "duka",
        { hl: d / 2, hw: w / 2 },
      )}
    >
      {/* The walls, and a darker painted band along the foot. */}
      <TiledBox
        name="walls"
        size={[w, h, d]}
        surface={s.plaster}
        colour={wall}
        position={[0, h / 2, 0]}
        shadows={shadows}
      />
      <Box
        size={[w + 0.04, 0.9, d + 0.04]}
        position={[0, 0.45, 0]}
        shadows={shadows}
      >
        <meshStandardMaterial color={band} roughness={0.95} />
      </Box>
      {/* The roof: mabati, falling to the back; a house's is pitched. */}
      {kind === "house" ? (
        <HouseRoof
          w={w}
          d={d}
          h={h}
          roof={roofSurface}
          walls={s.plaster}
          wall={wall}
          gable={gable}
          shadows={shadows}
        />
      ) : (
        <TiledBox
          size={[w + 0.6, 0.05, d + 0.6]}
          surface={roofSurface}
          colour="#c9ccd0"
          roughness={0.55}
          metalness={0.55}
          position={[0, h + 0.25, 0]}
          rotation-x={-0.08}
          shadows={shadows}
        />
      )}
      {/* The front: steel shutters and a door. */}
      {Array.from({ length: bays }, (_, i) => {
        const x = -w / 2 + (w / bays) * (i + 0.5);
        const open = pick(seed + i, 3) !== 0;
        const size: [number, number, number] = [
          Math.min(1.9, w / bays - 0.4),
          2.3,
          0.05,
        ];
        return open ? (
          <Box
            key={i}
            name="door"
            size={size}
            position={[x, 1.15, front]}
            shadows={shadows}
          >
            <meshStandardMaterial color="#1d1b19" roughness={1} />
          </Box>
        ) : (
          <TiledBox
            key={i}
            name="shutter"
            size={size}
            surface={s.shutter}
            colour="#b9bec4"
            roughness={0.5}
            metalness={0.4}
            position={[x, 1.15, front]}
            shadows={shadows}
          />
        );
      })}
      {kind !== "house" ? (
        <>
          {/* A mabati lean-to over the front, on timber posts. */}
          <TiledBox
            name="lean-to"
            size={[w + 0.4, 0.04, deep]}
            surface={roofSurface}
            colour="#c9ccd0"
            roughness={0.55}
            metalness={0.55}
            position={[0, 2.75, front + deep / 2]}
            rotation-x={0.12}
            shadows={shadows}
          />
          {[-w / 2, 0, w / 2].map((x) => (
            <Box
              key={x}
              name="post"
              size={[0.1, 2.7, 0.1]}
              position={[x * 0.95, 1.35, front + deep - 0.1]}
              shadows={shadows}
            >
              <meshStandardMaterial color="#6b4a2b" roughness={0.9} />
            </Box>
          ))}
          {art && ad?.shopBoard ? (
            <AdBoard
              art={art}
              width={ad.shopBoard.width}
              height={ad.shopBoard.height}
              room={w - 0.6}
              deep={deep}
              front={front}
              shadows={shadows}
            />
          ) : (
            // The name board, hand painted, on the wall above the lean-to.
            <NameBoard
              text={board.text}
              bg={board.bg}
              fg={board.fg}
              width={Math.min(w - 0.6, 6.5)}
              y={kind === "block" ? 3.4 : 3.0}
              z={front + 0.02}
            />
          )}
        </>
      ) : null}
      {kind === "block" ? (
        <Balcony w={w} front={front} shadows={shadows} />
      ) : null}
    </group>
  );
}

/** A house's pitched mabati roof and its two plastered gable ends. */
function HouseRoof({
  w,
  d,
  h,
  roof,
  walls,
  wall,
  gable,
  shadows,
}: {
  w: number;
  d: number;
  h: number;
  roof: Surface;
  walls: Surface;
  wall: string;
  gable: THREE.Shape;
  shadows: boolean;
}) {
  const half = (d + 0.8) / 2;
  const rise = 1.2;
  const slope = Math.hypot(half, rise);
  const tilt = Math.atan2(rise, half);
  return (
    <>
      {[1, -1].map((side) => (
        <TiledBox
          key={side}
          size={[w + 0.5, 0.05, slope]}
          surface={roof}
          colour="#c9ccd0"
          roughness={0.55}
          metalness={0.55}
          position={[0, h + rise / 2, (side * half) / 2]}
          rotation-x={side * tilt}
          shadows={shadows}
        />
      ))}
      {[w / 2, -w / 2].map((x) => (
        <mesh key={x} position={[x, h, 0]} rotation-y={Math.PI / 2}>
          <shapeGeometry args={[gable]} />
          <meshStandardMaterial
            map={walls.map}
            normalMap={walls.normal}
            color={wall}
            roughness={0.9}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}
    </>
  );
}

/**
 * The ad's own board, true to its picture's shape, standing on the
 * lean-to's front edge on a dark backing, as a company's sign does over a
 * duka's verandah: in full view of the road.
 */
function AdBoard({
  art,
  width,
  height,
  room,
  deep,
  front,
  shadows,
}: {
  art: THREE.Texture;
  width: number;
  height: number;
  room: number;
  deep: number;
  front: number;
  shadows: boolean;
}) {
  const bh = 1.1;
  const bw = Math.min((bh * width) / height, room);
  const edgeY = 2.75 - Math.sin(0.12) * (deep / 2);
  const y = edgeY + 0.04 + bh / 2;
  const z = front + deep - 0.04;
  return (
    <>
      <Box
        size={[bw + 0.1, bh + 0.1, 0.06]}
        position={[0, y, z - 0.03]}
        shadows={shadows}
      >
        <meshStandardMaterial color="#2a2d33" roughness={0.7} />
      </Box>
      <mesh name="board" position={[0, y, z + 0.005]}>
        <planeGeometry args={[bw, bh]} />
        {/* The ad's picture is shared (`scene-ad.ts` keeps it). */}
        <meshStandardMaterial map={art} roughness={0.75} />
      </mesh>
    </>
  );
}

/** A block's balcony along the upper floor, its rail and its windows. */
function Balcony({
  w,
  front,
  shadows,
}: {
  w: number;
  front: number;
  shadows: boolean;
}) {
  const bars: number[] = [];
  for (let x = -w / 2; x <= w / 2 + 0.01; x += 0.5) bars.push(x);
  return (
    <>
      <Box
        size={[w, 0.15, 1.2]}
        position={[0, 3.9, front + 0.6]}
        shadows={shadows}
      >
        <meshStandardMaterial color="#b8b2a6" roughness={0.9} />
      </Box>
      <group name="rail">
        <Box
          size={[w, 0.06, 0.06]}
          position={[0, 4.9, front + 1.18]}
          shadows={shadows}
        >
          <meshStandardMaterial
            color="#2d2f33"
            roughness={0.6}
            metalness={0.5}
          />
        </Box>
        {bars.map((x) => (
          <mesh
            key={x}
            geometry={RAIL_BAR}
            material={RAIL}
            position={[x, 4.4, front + 1.18]}
            castShadow={shadows}
            receiveShadow
            dispose={null}
          />
        ))}
      </group>
      {[0, 1, 2].map((i) => (
        <Box
          key={i}
          size={[1.1, 1.2, 0.05]}
          position={[-w / 3 + (w / 3) * i, 4.8, front]}
          shadows={shadows}
        >
          <meshStandardMaterial
            color="#3a4650"
            roughness={0.15}
            metalness={0.6}
          />
        </Box>
      ))}
    </>
  );
}

const RAIL = new THREE.MeshStandardMaterial({
  color: "#2d2f33",
  roughness: 0.6,
  metalness: 0.5,
});
const RAIL_BAR = new THREE.BoxGeometry(0.03, 1, 0.03);

// ---- a streetlight and a cone: the same for every copy ----------------------

const STEEL = new THREE.MeshStandardMaterial({
  color: "#9aa0a6",
  roughness: 0.45,
  metalness: 0.7,
});
const LAMP_HEAD = new THREE.MeshStandardMaterial({
  color: "#5d6166",
  roughness: 0.5,
});
const LENS = new THREE.MeshStandardMaterial({
  color: "#f4f1e6",
  emissive: "#fff1c9",
  emissiveIntensity: 0.25,
});
const LIGHT_PARTS = {
  pole: new THREE.CylinderGeometry(0.07, 0.11, 8, 10),
  arm: new THREE.CylinderGeometry(0.04, 0.04, 1.8, 8),
  head: new THREE.BoxGeometry(0.28, 0.1, 0.6),
  lens: new THREE.PlaneGeometry(0.22, 0.5),
};

/**
 * A Kenyan streetlight: a tall galvanised pole, an outreach arm over the
 * road, an LED head. `rotation` turns the arm (0 reaches toward +z).
 */
export function StreetLight({
  position,
  rotation = 0,
  tier,
}: {
  position: [number, number, number];
  rotation?: number;
  tier: BoardTier;
}) {
  const shadows = tier === "high";
  return (
    <group
      position={position}
      rotation={[0, rotation, 0]}
      userData={stillData("streetlight", { r: 0.12 })}
    >
      <mesh
        name="pole"
        geometry={LIGHT_PARTS.pole}
        material={STEEL}
        position-y={4}
        castShadow={shadows}
        dispose={null}
      />
      <mesh
        name="arm"
        geometry={LIGHT_PARTS.arm}
        material={STEEL}
        position={[0, 8.05, 0.85]}
        rotation-x={Math.PI / 2 - 0.18}
        castShadow={shadows}
        dispose={null}
      />
      <mesh
        name="head"
        geometry={LIGHT_PARTS.head}
        material={LAMP_HEAD}
        position={[0, 8.2, 1.8]}
        castShadow={shadows}
        dispose={null}
      />
      <mesh
        name="lens"
        geometry={LIGHT_PARTS.lens}
        material={LENS}
        position={[0, 8.14, 1.8]}
        rotation-x={Math.PI / 2}
        castShadow={shadows}
        dispose={null}
      />
    </group>
  );
}

const ORANGE = new THREE.MeshStandardMaterial({
  color: "#f06a12",
  roughness: 0.55,
});
const REFLECTIVE = new THREE.MeshStandardMaterial({
  color: "#f2f2ee",
  roughness: 0.35,
});
const CONE_PARTS = {
  body: new THREE.ConeGeometry(0.16, 0.68, 14),
  foot: new THREE.BoxGeometry(0.4, 0.04, 0.4),
  bands: [
    {
      y: 0.5,
      geometry: new THREE.CylinderGeometry(0.075, 0.087, 0.06, 14, 1, true),
    },
    {
      y: 0.33,
      geometry: new THREE.CylinderGeometry(0.115, 0.127, 0.06, 14, 1, true),
    },
  ],
};

/** A traffic cone: orange, two white reflective bands, a square foot. */
export function Cone({ position }: { position: [number, number, number] }) {
  return (
    <group position={position} userData={stillData("cone", { r: 0.18 })}>
      <mesh
        geometry={CONE_PARTS.body}
        material={ORANGE}
        position-y={0.38}
        castShadow
        dispose={null}
      />
      <mesh
        geometry={CONE_PARTS.foot}
        material={ORANGE}
        position-y={0.02}
        castShadow
        dispose={null}
      />
      {CONE_PARTS.bands.map((band) => (
        <mesh
          key={band.y}
          geometry={band.geometry}
          material={REFLECTIVE}
          position-y={band.y}
          castShadow
          dispose={null}
        />
      ))}
    </group>
  );
}
