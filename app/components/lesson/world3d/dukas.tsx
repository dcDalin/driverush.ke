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
 */
import { useTexture } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";

import { analytics } from "~/lib/analytics";
import type { BoardTier } from "~/lib/board/quality";
import type { Promo } from "~/lib/promos/types";

import { markStill } from "./overlap-watch";
import { adPicture, useLessonSceneAd } from "./scene-ad";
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

function useSurfaces() {
  const names = ["plaster", "mabati", "mabati-rust", "shutter"] as const;
  const urls = names.flatMap((n) => {
    const t = TEXTURES[n];
    return [t.colour, t.normal!];
  });
  const loaded = useTexture(urls);
  return React.useMemo(() => {
    const out = {} as Record<
      (typeof names)[number],
      { map: THREE.Texture; normal: THREE.Texture; metres: number }
    >;
    names.forEach((n, i) => {
      const map = loaded[i * 2]!;
      const normal = loaded[i * 2 + 1]!;
      for (const t of [map, normal]) t.wrapS = t.wrapT = THREE.RepeatWrapping;
      map.colorSpace = THREE.SRGBColorSpace;
      out[n] = { map, normal, metres: TEXTURES[n].metres };
    });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);
}

/** A material tiled by the metre on a face `w` by `h` metres. */
function tiled(
  s: { map: THREE.Texture; normal: THREE.Texture; metres: number },
  w: number,
  h: number,
  colour: string,
  roughness = 0.9,
  metalness = 0,
) {
  const map = s.map.clone();
  const normal = s.normal.clone();
  for (const t of [map, normal]) {
    t.repeat.set(w / s.metres, h / s.metres);
    t.needsUpdate = true;
  }
  return new THREE.MeshStandardMaterial({
    map,
    normalMap: normal,
    color: colour,
    roughness,
    metalness,
  });
}

function boardTexture(text: string, bg: string, fg: string) {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 160;
  const ctx = c.getContext("2d")!;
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
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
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
  const art = ad?.shopBoard ? React.use(adPicture(ad.shopBoard.src)) : null;
  React.useEffect(() => {
    if (!ad || !art) return;
    analytics.promoShown({
      promo: ad.slug,
      place: "shop_board",
      lesson: window.location.pathname,
    });
  }, [ad, art]);
  const group = React.useMemo(() => {
    const g = new THREE.Group();
    const wall = WALLS[pick(seed, WALLS.length)]!;
    const rust = pick(seed + 7, 3) === 0;
    const roofSurface = rust ? s["mabati-rust"] : s.mabati;
    const w = kind === "house" ? 6 : 7 + pick(seed + 1, 3);
    const d = kind === "house" ? 5 : 6;
    const h = kind === "block" ? 6.2 : kind === "house" ? 2.8 : 3.3;
    const box = (
      bw: number,
      bh: number,
      bd: number,
      mat: THREE.Material | THREE.Material[],
      x: number,
      y: number,
      z: number,
    ) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mat);
      m.position.set(x, y, z);
      m.castShadow = tier === "high";
      m.receiveShadow = true;
      g.add(m);
      return m;
    };
    // The walls, and a darker painted band along the foot.
    const walls = tiled(s.plaster, w, h, wall);
    box(w, h, d, walls, 0, h / 2, 0);
    const band = new THREE.MeshStandardMaterial({
      color: new THREE.Color(wall).multiplyScalar(0.55),
      roughness: 0.95,
    });
    box(w + 0.04, 0.9, d + 0.04, band, 0, 0.45, 0);
    // The roof: mabati, falling to the back; a house's is pitched.
    const roofMat = tiled(roofSurface, w + 0.6, d + 0.6, "#c9ccd0", 0.55, 0.55);
    if (kind === "house") {
      const half = (d + 0.8) / 2;
      const rise = 1.2;
      const slope = Math.hypot(half, rise);
      const tilt = Math.atan2(rise, half);
      for (const side of [1, -1]) {
        const r = box(
          w + 0.5,
          0.05,
          slope,
          roofMat,
          0,
          h + rise / 2,
          (side * half) / 2,
        );
        r.rotation.x = side * tilt;
      }
      const gable = new THREE.Shape([
        new THREE.Vector2(-d / 2, 0),
        new THREE.Vector2(d / 2, 0),
        new THREE.Vector2(0, rise),
      ]);
      for (const x of [w / 2, -w / 2]) {
        const m = new THREE.Mesh(new THREE.ShapeGeometry(gable), walls);
        m.position.set(x, h, 0);
        m.rotation.y = Math.PI / 2;
        (m.material as THREE.Material).side = THREE.DoubleSide;
        g.add(m);
      }
    } else {
      const roof = box(w + 0.6, 0.05, d + 0.6, roofMat, 0, h + 0.25, 0);
      roof.rotation.x = -0.08;
    }
    // The front: steel shutters and a door.
    const front = d / 2 + 0.02;
    const shutters = tiled(s.shutter, 1.8, 2.3, "#b9bec4", 0.5, 0.4);
    const bays = kind === "house" ? 1 : Math.max(2, Math.floor(w / 2.6));
    for (let i = 0; i < bays; i += 1) {
      const x = -w / 2 + (w / bays) * (i + 0.5);
      const open = pick(seed + i, 3) !== 0;
      const mat = open
        ? new THREE.MeshStandardMaterial({ color: "#1d1b19", roughness: 1 })
        : shutters;
      box(Math.min(1.9, w / bays - 0.4), 2.3, 0.05, mat, x, 1.15, front);
    }
    if (kind !== "house") {
      // A mabati lean-to over the front, on timber posts.
      const deep = 1.8;
      const shade = box(
        w + 0.4,
        0.04,
        deep,
        roofMat,
        0,
        2.75,
        front + deep / 2,
      );
      shade.rotation.x = 0.12;
      const timber = new THREE.MeshStandardMaterial({
        color: "#6b4a2b",
        roughness: 0.9,
      });
      for (const x of [-w / 2, 0, w / 2]) {
        box(0.1, 2.7, 0.1, timber, x * 0.95, 1.35, front + deep - 0.1);
      }
      const boardY = kind === "block" ? 3.4 : 3.0;
      if (art && ad?.shopBoard) {
        // The ad's own board, true to its picture's shape, standing on
        // the lean-to's front edge on a dark backing, as a company's sign
        // does over a duka's verandah: in full view of the road.
        const bh = 1.1;
        const bw = Math.min(
          (bh * ad.shopBoard.width) / ad.shopBoard.height,
          w - 0.6,
        );
        const edgeY = 2.75 - Math.sin(0.12) * (deep / 2);
        const y = edgeY + 0.04 + bh / 2;
        const z = front + deep - 0.04;
        const backing = new THREE.MeshStandardMaterial({
          color: "#2a2d33",
          roughness: 0.7,
        });
        box(bw + 0.1, bh + 0.1, 0.06, backing, 0, y, z - 0.03);
        const sign = new THREE.Mesh(
          new THREE.PlaneGeometry(bw, bh),
          new THREE.MeshStandardMaterial({ map: art, roughness: 0.75 }),
        );
        sign.position.set(0, y, z + 0.005);
        g.add(sign);
      } else {
        // The name board, hand painted, on the wall above the lean-to.
        const b = BOARDS[pick(seed + 3, BOARDS.length)]!;
        const board = new THREE.Mesh(
          new THREE.PlaneGeometry(Math.min(w - 0.6, 6.5), 0.9),
          new THREE.MeshStandardMaterial({
            map: boardTexture(b.text, b.bg, b.fg),
            roughness: 0.8,
          }),
        );
        board.position.set(0, boardY, front + 0.02);
        g.add(board);
      }
    }
    if (kind === "block") {
      // A balcony along the upper floor, with a rail.
      const slab = new THREE.MeshStandardMaterial({
        color: "#b8b2a6",
        roughness: 0.9,
      });
      box(w, 0.15, 1.2, slab, 0, 3.9, front + 0.6);
      const rail = new THREE.MeshStandardMaterial({
        color: "#2d2f33",
        roughness: 0.6,
        metalness: 0.5,
      });
      box(w, 0.06, 0.06, rail, 0, 4.9, front + 1.18);
      for (let x = -w / 2; x <= w / 2 + 0.01; x += 0.5) {
        box(0.03, 1, 0.03, rail, x, 4.4, front + 1.18);
      }
      const glass = new THREE.MeshStandardMaterial({
        color: "#3a4650",
        roughness: 0.15,
        metalness: 0.6,
      });
      for (let i = 0; i < 3; i += 1) {
        box(1.1, 1.2, 0.05, glass, -w / 3 + (w / 3) * i, 4.8, front);
      }
    }
    // The walls only: a boda under the lean-to, or a car at the shop's
    // front on the murram, is where people park.
    const footprint = new THREE.Object3D();
    markStill(
      footprint,
      kind === "house" ? "house" : kind === "block" ? "block" : "duka",
      { hl: d / 2, hw: w / 2 },
    );
    g.add(footprint);
    return g;
  }, [kind, seed, s, tier, art, ad]);
  return (
    <primitive object={group} position={position} rotation={[0, rotation, 0]} />
  );
}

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
  const group = React.useMemo(() => {
    const g = new THREE.Group();
    const steel = new THREE.MeshStandardMaterial({
      color: "#9aa0a6",
      roughness: 0.45,
      metalness: 0.7,
    });
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.11, 8, 10),
      steel,
    );
    pole.position.y = 4;
    const arm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 1.8, 8),
      steel,
    );
    arm.rotation.x = Math.PI / 2 - 0.18;
    arm.position.set(0, 8.05, 0.85);
    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.1, 0.6),
      new THREE.MeshStandardMaterial({ color: "#5d6166", roughness: 0.5 }),
    );
    head.position.set(0, 8.2, 1.8);
    const lens = new THREE.Mesh(
      new THREE.PlaneGeometry(0.22, 0.5),
      new THREE.MeshStandardMaterial({
        color: "#f4f1e6",
        emissive: "#fff1c9",
        emissiveIntensity: 0.25,
      }),
    );
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, 8.14, 1.8);
    g.add(pole, arm, head, lens);
    markStill(g, "streetlight", { r: 0.12 });
    g.traverse((n) => {
      if ((n as THREE.Mesh).isMesh) n.castShadow = tier === "high";
    });
    return g;
  }, [tier]);
  return (
    <primitive object={group} position={position} rotation={[0, rotation, 0]} />
  );
}

/** A traffic cone: orange, two white reflective bands, a square foot. */
export function Cone({ position }: { position: [number, number, number] }) {
  const parts = React.useMemo(() => {
    const orange = new THREE.MeshStandardMaterial({
      color: "#f06a12",
      roughness: 0.55,
    });
    const white = new THREE.MeshStandardMaterial({
      color: "#f2f2ee",
      roughness: 0.35,
    });
    const g = new THREE.Group();
    markStill(g, "cone", { r: 0.18 });
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.68, 14), orange);
    body.position.y = 0.38;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.04, 0.4), orange);
    foot.position.y = 0.02;
    g.add(body, foot);
    for (const [y, r] of [
      [0.5, 0.075],
      [0.33, 0.115],
    ] as const) {
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(r, r + 0.012, 0.06, 14, 1, true),
        white,
      );
      band.position.y = y;
      g.add(band);
    }
    g.traverse((n) => {
      if ((n as THREE.Mesh).isMesh) n.castShadow = true;
    });
    return g;
  }, []);
  return <primitive object={parts} position={position} />;
}
