/**
 * A Kenyan traffic signal in 3D: a galvanised pole, its foot banded black
 * and white, carrying one or more heads, each a black housing on a black
 * backboard with a white border, three lenses under their visors (red on
 * top, amber, green). A lit lens glows (an emissive lens and a soft halo
 * that only shows from in front); a dark one keeps its tint, so dead
 * lights (`lamps` empty) read as dead, not missing.
 *
 * What is lit is plain data (`Lamp[]`) or a function of the scene clock's
 * moment, read every frame, so a light changes exactly when the scene's
 * clock says (what is judged is what was seen).
 */
import { useFrame, useThree } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";

import type { BoardTier } from "~/lib/board/quality";
import type { Lamp } from "~/lib/lesson/lights";

import type { Clock } from "./actors";
import { markStill } from "./overlap-watch";

export type LampsAt = readonly Lamp[] | ((t: number) => readonly Lamp[]);

const ORDER: readonly Lamp[] = ["red", "amber", "green"];

const LIT: Record<Lamp, string> = {
  red: "#ff2818",
  amber: "#ffa600",
  green: "#00e0a8",
};
const DARK: Record<Lamp, string> = {
  red: "#3d0d0b",
  amber: "#3b2a09",
  green: "#062c22",
};

/** Lens middles up the housing (m), spacing, and the lens radius (m). */
const SPACING = 0.32;
const LENS = 0.125;
const HOUSING = { w: 0.4, h: 1.04, d: 0.26 };

let haloTexture: THREE.Texture | null = null;
/** A soft round glow, drawn once. */
function halo() {
  if (haloTexture) return haloTexture;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.25, "rgba(255,255,255,0.55)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  haloTexture = new THREE.CanvasTexture(c);
  haloTexture.colorSpace = THREE.SRGBColorSpace;
  return haloTexture;
}

type Head = {
  group: THREE.Group;
  lenses: Record<Lamp, THREE.MeshStandardMaterial>;
  halos: Record<Lamp, THREE.Sprite>;
};

/** One head, its lenses facing +z, its middle at the origin. */
function makeHead(tier: BoardTier): Head {
  const g = new THREE.Group();
  const black = new THREE.MeshStandardMaterial({
    color: "#15171b",
    roughness: 0.55,
    metalness: 0.2,
  });
  const white = new THREE.MeshStandardMaterial({
    color: "#e9e9e4",
    roughness: 0.6,
  });
  const border = new THREE.Mesh(
    new THREE.BoxGeometry(HOUSING.w + 0.34, HOUSING.h + 0.3, 0.02),
    white,
  );
  border.position.z = -HOUSING.d / 2 - 0.02;
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(HOUSING.w + 0.26, HOUSING.h + 0.22, 0.03),
    black,
  );
  board.position.z = -HOUSING.d / 2 - 0.005;
  const housing = new THREE.Mesh(
    new THREE.BoxGeometry(HOUSING.w, HOUSING.h, HOUSING.d),
    black,
  );
  g.add(border, board, housing);
  // A visor over each lens: a half tube, open below.
  const visorGeometry = new THREE.CylinderGeometry(
    LENS + 0.03,
    LENS + 0.03,
    0.2,
    14,
    1,
    true,
    Math.PI / 2,
    Math.PI,
  );
  visorGeometry.rotateX(Math.PI / 2);
  const visorMaterial = black.clone();
  visorMaterial.side = THREE.DoubleSide;
  const lensGeometry = new THREE.CircleGeometry(LENS, 24);
  const lenses = {} as Head["lenses"];
  const halos = {} as Head["halos"];
  ORDER.forEach((lamp, i) => {
    const y = (1 - i) * SPACING;
    const lens = new THREE.MeshStandardMaterial({
      color: DARK[lamp],
      emissive: LIT[lamp],
      emissiveIntensity: 0,
      roughness: 0.25,
      metalness: 0,
    });
    const face = new THREE.Mesh(lensGeometry, lens);
    face.position.set(0, y, HOUSING.d / 2 + 0.004);
    const visor = new THREE.Mesh(visorGeometry, visorMaterial);
    visor.position.set(0, y, HOUSING.d / 2 + 0.1);
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: halo(),
        color: LIT[lamp],
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0.85,
      }),
    );
    glow.scale.setScalar(0.95);
    glow.position.set(0, y, HOUSING.d / 2 + 0.06);
    glow.visible = false;
    g.add(face, visor, glow);
    lenses[lamp] = lens;
    halos[lamp] = glow;
  });
  g.traverse((n) => {
    if ((n as THREE.Mesh).isMesh) n.castShadow = tier === "high";
  });
  return { group: g, lenses, halos };
}

function makePole(height: number, tier: BoardTier) {
  const g = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({
    color: "#8f969d",
    roughness: 0.45,
    metalness: 0.65,
  });
  const black = new THREE.MeshStandardMaterial({
    color: "#17181b",
    roughness: 0.6,
  });
  const white = new THREE.MeshStandardMaterial({
    color: "#ecece6",
    roughness: 0.6,
  });
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.07, height, 12),
    steel,
  );
  pole.position.y = height / 2;
  g.add(pole);
  // The foot, banded black and white so it is seen.
  const band = new THREE.CylinderGeometry(0.075, 0.075, 0.25, 12);
  for (let i = 0; i < 6; i += 1) {
    const b = new THREE.Mesh(band, i % 2 === 0 ? black : white);
    b.position.y = 0.125 + i * 0.25;
    g.add(b);
  }
  g.traverse((n) => {
    if ((n as THREE.Mesh).isMesh) n.castShadow = tier === "high";
  });
  return g;
}

/**
 * A signal post at a spot (m), with a head facing each of `faces`
 * (radians about the vertical: 0 faces +z, toward the camera's side;
 * π/2 faces +x).
 */
export function SignalPost({
  x,
  z,
  y = 0,
  faces,
  lamps,
  clock,
  tier,
  height = 2.6,
  scale = 1,
}: {
  x: number;
  z: number;
  /** The ground's height there (m): a pavement's top. */
  y?: number;
  faces: readonly number[];
  lamps: LampsAt;
  clock: Clock;
  tier: BoardTier;
  /** Metres from the ground to the bottom of the heads. */
  height?: number;
  /**
   * Bigger than life, for a picture that shows a whole junction on a
   * phone (the lamps must read from across it).
   */
  scale?: number;
}) {
  const made = React.useMemo(() => {
    const group = new THREE.Group();
    group.add(makePole(height + 0.1, tier));
    markStill(group, "signal post", { r: 0.12 });
    const heads = faces.map((face) => {
      const head = makeHead(tier);
      const arm = new THREE.Group();
      arm.rotation.y = face;
      head.group.position.set(0, height + HOUSING.h / 2, 0.2);
      arm.add(head.group);
      group.add(arm);
      return head;
    });
    return { group, heads };
  }, [faces, height, tier]);

  const invalidate = useThree((s) => s.invalidate);
  // A light set as data draws again when it changes.
  const key = typeof lamps === "function" ? null : lamps.join(" ");
  React.useEffect(() => {
    invalidate();
  }, [key, invalidate]);

  const shown = React.useRef<string | null>(null);
  const camera = useThree((s) => s.camera);
  const scratch = React.useMemo(
    () => ({
      normal: new THREE.Vector3(),
      at: new THREE.Vector3(),
      to: new THREE.Vector3(),
    }),
    [],
  );
  useFrame(() => {
    const lit = typeof lamps === "function" ? lamps(clock.now()) : lamps;
    const now = lit.join(" ");
    const changed = now !== shown.current;
    shown.current = now;
    for (const head of made.heads) {
      // The halo only shows from in front of the head.
      head.group.getWorldDirection(scratch.normal);
      head.group.getWorldPosition(scratch.at);
      scratch.to.copy(camera.position).sub(scratch.at);
      const facing = scratch.normal.dot(scratch.to) > 0;
      for (const lamp of ORDER) {
        const on = lit.includes(lamp);
        if (changed) {
          head.lenses[lamp].color.set(on ? LIT[lamp] : DARK[lamp]);
          head.lenses[lamp].emissiveIntensity = on ? 2.6 : 0;
        }
        head.halos[lamp].visible = on && facing;
      }
    }
  });

  return <primitive object={made.group} position={[x, y, z]} scale={scale} />;
}
