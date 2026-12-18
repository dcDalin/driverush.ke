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
import { type ThreeElements, useFrame, useThree } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";

import type { BoardTier } from "~/lib/board/quality";
import type { Lamp } from "~/lib/lesson/lights";

import type { Clock } from "./actors";
import { canvasTexture } from "./canvas-texture";
import { stillData } from "./overlap-watch";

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
  haloTexture = canvasTexture(64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.25, "rgba(255,255,255,0.55)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  });
  haloTexture.colorSpace = THREE.SRGBColorSpace;
  return haloTexture;
}

// What every head and pole shares, made once (`dispose={null}` below).
const BLACK = new THREE.MeshStandardMaterial({
  color: "#15171b",
  roughness: 0.55,
  metalness: 0.2,
});
const WHITE = new THREE.MeshStandardMaterial({
  color: "#e9e9e4",
  roughness: 0.6,
});
const VISOR_BLACK = new THREE.MeshStandardMaterial({
  color: "#15171b",
  roughness: 0.55,
  metalness: 0.2,
  side: THREE.DoubleSide,
});
const STEEL = new THREE.MeshStandardMaterial({
  color: "#8f969d",
  roughness: 0.45,
  metalness: 0.65,
});
const BAND_BLACK = new THREE.MeshStandardMaterial({
  color: "#17181b",
  roughness: 0.6,
});
const BAND_WHITE = new THREE.MeshStandardMaterial({
  color: "#ecece6",
  roughness: 0.6,
});
const HEAD_PARTS = {
  border: new THREE.BoxGeometry(HOUSING.w + 0.34, HOUSING.h + 0.3, 0.02),
  board: new THREE.BoxGeometry(HOUSING.w + 0.26, HOUSING.h + 0.22, 0.03),
  housing: new THREE.BoxGeometry(HOUSING.w, HOUSING.h, HOUSING.d),
  // A visor over each lens: a half tube, open below.
  visor: new THREE.CylinderGeometry(
    LENS + 0.03,
    LENS + 0.03,
    0.2,
    14,
    1,
    true,
    Math.PI / 2,
    Math.PI,
  ).rotateX(Math.PI / 2),
  lens: new THREE.CircleGeometry(LENS, 24),
  band: new THREE.CylinderGeometry(0.075, 0.075, 0.25, 12),
};

const halos = new Map<Lamp, THREE.SpriteMaterial>();
/** A lamp's glow, shared by every head (each head shows or hides its own). */
function haloMaterial(lamp: Lamp) {
  let m = halos.get(lamp);
  if (!m) {
    m = new THREE.SpriteMaterial({
      map: halo(),
      color: LIT[lamp],
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0.85,
    });
    halos.set(lamp, m);
  }
  return m;
}

const scratch = {
  normal: new THREE.Vector3(),
  at: new THREE.Vector3(),
  to: new THREE.Vector3(),
};

/**
 * One head, its lenses facing +z, its middle at the origin: lit from the
 * scene clock's moment every frame (its lenses its own, to light).
 */
function Head({
  lamps,
  clock,
  shadows,
  ...props
}: ThreeElements["group"] & {
  lamps: LampsAt;
  clock: Clock;
  shadows: boolean;
}) {
  const group = React.useRef<THREE.Group>(null!);
  const lenses = React.useRef<
    Partial<Record<Lamp, THREE.MeshStandardMaterial | null>>
  >({});
  const glows = React.useRef<Partial<Record<Lamp, THREE.Sprite | null>>>({});
  const shown = React.useRef<string | null>(null);
  const camera = useThree((s) => s.camera);
  useFrame(() => {
    const lit = typeof lamps === "function" ? lamps(clock.now()) : lamps;
    const now = lit.join(" ");
    const changed = now !== shown.current;
    shown.current = now;
    // The halo only shows from in front of the head.
    group.current.getWorldDirection(scratch.normal);
    group.current.getWorldPosition(scratch.at);
    scratch.to.copy(camera.position).sub(scratch.at);
    const facing = scratch.normal.dot(scratch.to) > 0;
    for (const lamp of ORDER) {
      const on = lit.includes(lamp);
      const lens = lenses.current[lamp];
      if (changed && lens) {
        lens.color.set(on ? LIT[lamp] : DARK[lamp]);
        lens.emissiveIntensity = on ? 2.6 : 0;
      }
      const glow = glows.current[lamp];
      if (glow) glow.visible = on && facing;
    }
  });
  return (
    <group ref={group} {...props}>
      <mesh
        geometry={HEAD_PARTS.border}
        material={WHITE}
        position-z={-HOUSING.d / 2 - 0.02}
        castShadow={shadows}
        dispose={null}
      />
      <mesh
        geometry={HEAD_PARTS.board}
        material={BLACK}
        position-z={-HOUSING.d / 2 - 0.005}
        castShadow={shadows}
        dispose={null}
      />
      <mesh
        name="housing"
        geometry={HEAD_PARTS.housing}
        material={BLACK}
        castShadow={shadows}
        dispose={null}
      />
      {ORDER.map((lamp, i) => {
        const y = (1 - i) * SPACING;
        return (
          <React.Fragment key={lamp}>
            <mesh
              name={`lens-${lamp}`}
              geometry={HEAD_PARTS.lens}
              position={[0, y, HOUSING.d / 2 + 0.004]}
              castShadow={shadows}
            >
              {/* Its own: this head lights it. */}
              <meshStandardMaterial
                ref={(m) => {
                  lenses.current[lamp] = m;
                }}
                color={DARK[lamp]}
                emissive={LIT[lamp]}
                emissiveIntensity={0}
                roughness={0.25}
                metalness={0}
              />
            </mesh>
            <mesh
              geometry={HEAD_PARTS.visor}
              material={VISOR_BLACK}
              position={[0, y, HOUSING.d / 2 + 0.1]}
              castShadow={shadows}
              dispose={null}
            />
            <sprite
              ref={(g) => {
                glows.current[lamp] = g;
              }}
              name={`halo-${lamp}`}
              material={haloMaterial(lamp)}
              scale={0.95}
              position={[0, y, HOUSING.d / 2 + 0.06]}
              visible={false}
              dispose={null}
            />
          </React.Fragment>
        );
      })}
    </group>
  );
}

/** A pole `height` tall, its foot banded black and white so it is seen. */
function Pole({ height, shadows }: { height: number; shadows: boolean }) {
  return (
    <>
      {/* Its own cylinder (its height is this post's); the steel is shared,
          and a material given as a prop is never freed with the mesh. */}
      <mesh position-y={height / 2} material={STEEL} castShadow={shadows}>
        <cylinderGeometry args={[0.055, 0.07, height, 12]} />
      </mesh>
      {Array.from({ length: 6 }, (_, i) => (
        <mesh
          key={i}
          geometry={HEAD_PARTS.band}
          material={i % 2 === 0 ? BAND_BLACK : BAND_WHITE}
          position-y={0.125 + i * 0.25}
          castShadow={shadows}
          dispose={null}
        />
      ))}
    </>
  );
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
  const invalidate = useThree((s) => s.invalidate);
  // A light set as data draws again when it changes.
  const key = typeof lamps === "function" ? null : lamps.join(" ");
  React.useEffect(() => {
    invalidate();
  }, [key, invalidate]);
  const shadows = tier === "high";
  return (
    <group
      position={[x, y, z]}
      scale={scale}
      userData={stillData("signal post", { r: 0.12 })}
    >
      <Pole height={height + 0.1} shadows={shadows} />
      {faces.map((face, i) => (
        <group key={`${i}:${face}`} rotation-y={face}>
          <Head
            lamps={lamps}
            clock={clock}
            shadows={shadows}
            position={[0, height + HOUSING.h / 2, 0.2]}
          />
        </group>
      ))}
    </group>
  );
}
