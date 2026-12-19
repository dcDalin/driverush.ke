/**
 * A sign off our chart, standing by a lab's road: its face is the chart's
 * own artwork (cut by `npm run build:lab-signs`, a few kB each, listed in
 * `lab-signs.gen.ts`), on a galvanised post, or two posts under a wide
 * board. Its back is the face's outline in dull metal.
 *
 * Tapped, it says its name with the clip the trainer plays (`playVoice`),
 * where a sign in the lesson may speak (`useMaySpeak`: lesson sound on,
 * never in a question still being asked). With a `caption`, its words show
 * over it for a moment as the camera comes up to it (`SignCaption`), under
 * the same rule (`useMayName`), so a lab's road teaches its signs as it
 * plays.
 *
 * Each sign's face and back are made once and shared by every copy of it
 * (`dispose={null}`); a copy's posts are its own (their height).
 */
import { Html } from "@react-three/drei";
import { type ThreeEvent, useFrame, useThree } from "@react-three/fiber";
import { useSturdyTexture } from "@workspace/board-3d/use-sturdy-texture";
import * as React from "react";
import * as THREE from "three";

import type { BoardTier } from "~/lib/board/quality";
import { playVoice, warmVoice } from "~/lib/sounds";

import { useMayName, useMaySpeak } from "../kit/sign-voice";
import { LAB_SIGNS, type LabSignSlug } from "./lab-signs.gen";
import { stillData } from "./overlap-watch";

export type { LabSignSlug };

const STEEL = new THREE.MeshStandardMaterial({
  color: "#a3a8ad",
  roughness: 0.45,
  metalness: 0.65,
});
const UNIT_FACE = new THREE.PlaneGeometry(1, 1);

const materials = new Map<
  THREE.Texture,
  { face: THREE.MeshStandardMaterial; back: THREE.MeshStandardMaterial }
>();
/** A face's painted front and its plain back, made once per picture. */
function materialsOf(texture: THREE.Texture) {
  let made = materials.get(texture);
  if (!made) {
    texture.anisotropy = Math.max(texture.anisotropy, 4);
    made = {
      face: new THREE.MeshStandardMaterial({
        map: texture,
        alphaTest: 0.5,
        roughness: 0.5,
      }),
      // The face's own picture, darkened to metal: only its outline shows.
      back: new THREE.MeshStandardMaterial({
        map: texture,
        color: "#2c2f33",
        alphaTest: 0.5,
        roughness: 0.7,
        metalness: 0.4,
      }),
    };
    materials.set(texture, made);
  }
  return made;
}

/** The face's height for a width (m), from the picture's own shape. */
export function faceHeight(slug: LabSignSlug, width: number): number {
  const sign = LAB_SIGNS[slug];
  return (width * sign.height) / sign.width;
}

/** Wider than this (width over height), a board stands on two posts. */
const TWO_POSTS = 1.5;

/**
 * The chart's sign `slug` at `position` (m, its foot on the ground), its
 * face toward +z turned by `rotation` (radians about the vertical). `width`
 * is the face's width (m); its height follows the picture. The face's
 * lower edge stands `clearance` metres up.
 */
export function ChartSign({
  slug,
  position,
  rotation = 0,
  width = 0.9,
  clearance = 1.6,
  caption,
  tier,
}: {
  slug: LabSignSlug;
  position: readonly [number, number, number];
  rotation?: number;
  width?: number;
  clearance?: number;
  /** Words shown over it as the camera comes up to it. */
  caption?: string;
  tier: BoardTier;
}) {
  const sign = LAB_SIGNS[slug];
  const texture = useSturdyTexture(sign.src, { anisotropy: 4 });
  const { face, back } = materialsOf(texture);
  const height = faceHeight(slug, width);
  const middle = clearance + height / 2;
  const posts =
    width / height > TWO_POSTS ? [-width * 0.32, width * 0.32] : [0];
  const shadows = tier === "high";
  const maySpeak = useMaySpeak();
  const gl = useThree((s) => s.gl);
  React.useEffect(() => {
    if (maySpeak) warmVoice(sign.audio);
  }, [maySpeak, sign.audio]);
  const tap = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    playVoice(sign.audio);
  };
  return (
    <group
      position={position as [number, number, number]}
      rotation={[0, rotation, 0]}
      userData={stillData(`${slug} sign`, {
        hl: Math.max(0.08, width / 2),
        hw: 0.08,
      })}
    >
      {posts.map((x) => (
        <mesh
          key={x}
          name="post"
          position={[x, middle / 2, -0.03]}
          material={STEEL}
          castShadow={shadows}
        >
          <cylinderGeometry args={[0.035, 0.04, middle, 10]} />
        </mesh>
      ))}
      <mesh
        name="face"
        geometry={UNIT_FACE}
        material={face}
        scale={[width, height, 1]}
        position={[0, middle, 0.01]}
        castShadow={shadows}
        dispose={null}
        onClick={maySpeak ? tap : undefined}
        onPointerOver={() => {
          if (maySpeak) gl.domElement.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          gl.domElement.style.cursor = "";
        }}
      />
      {caption ? (
        <SignCaption text={caption} at={[0, middle + height / 2 + 0.45, 0]} />
      ) : null}
      <mesh
        name="back"
        geometry={UNIT_FACE}
        material={back}
        scale={[width, height, 1]}
        position={[0, middle, -0.01]}
        rotation-y={Math.PI}
        dispose={null}
      />
    </group>
  );
}

/** How near the camera comes before a sign's caption shows (m). */
const CAPTION_WITHIN = 35;
/** How long it stays up, and how long out of sight before it may show again (s). */
const CAPTION_FOR = 2.8;
const CAPTION_REARM = 6;

const seen = new THREE.Vector3();

/**
 * Whether `point` (world) is in the middle of the picture and within
 * `within` metres of the camera: the moment a sign is worth naming.
 */
export function inSight(
  camera: THREE.Camera,
  point: THREE.Vector3,
  within: number,
): boolean {
  if (camera.position.distanceTo(point) > within) return false;
  seen.copy(point).project(camera);
  return (
    seen.z < 1 && Math.abs(seen.x) < 0.8 && seen.y > -0.85 && seen.y < 0.85
  );
}

/**
 * A sign's words over it, for a moment, the first time the camera comes up
 * to it (and again once it has been out of sight a while): an amber pill
 * like a scene's coach marks. Never where the sign may not name itself.
 */
function SignCaption({
  text,
  at,
}: {
  text: string;
  at: readonly [number, number, number];
}) {
  const mayName = useMayName();
  const anchor = React.useRef<THREE.Group>(null);
  const label = React.useRef<HTMLDivElement>(null);
  const state = React.useRef({ shownAt: -1, outSince: 0, done: false });
  const point = React.useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, clock }) => {
    const g = anchor.current;
    if (!g || !label.current) return;
    const now = clock.elapsedTime;
    const s = state.current;
    g.getWorldPosition(point);
    const near = mayName && inSight(camera, point, CAPTION_WITHIN);
    if (near) {
      if (!s.done && s.shownAt < 0) s.shownAt = now;
    } else if (s.outSince === 0) {
      s.outSince = now;
    }
    if (near) s.outSince = 0;
    // Out of sight long enough: it may name itself again next time.
    if (s.done && !near && s.outSince && now - s.outSince > CAPTION_REARM) {
      s.done = false;
      s.shownAt = -1;
    }
    const up = s.shownAt >= 0 && now - s.shownAt < CAPTION_FOR;
    if (s.shownAt >= 0 && !up) {
      s.done = true;
      s.shownAt = -1;
    }
    const opacity = up ? "1" : "0";
    if (label.current.style.opacity !== opacity) {
      label.current.style.opacity = opacity;
    }
  });
  return (
    <group
      ref={anchor}
      name="caption"
      position={at as [number, number, number]}
    >
      <Html center zIndexRange={[20, 0]} style={{ pointerEvents: "none" }}>
        <div
          ref={label}
          // Hidden until the camera comes up to it (the first frame decides).
          style={{ opacity: 0 }}
          className="rounded-full bg-amber px-2.5 py-1 text-[12px] font-semibold whitespace-nowrap text-amber-foreground shadow-md transition-opacity duration-300 sm:text-[13px]"
        >
          {text}
        </div>
      </Html>
    </group>
  );
}

/** A sign by a lab's road: which, where along it (m), and which side. */
export type RoadSignSpot = {
  slug: LabSignSlug;
  x: number;
  /** Your side of the road (the far one); else across it. */
  side?: "yours" | "across";
  width?: number;
  clearance?: number;
  /** Words over it as the camera comes up to it; the sign's name when left out, none when false. */
  caption?: string | false;
};

/**
 * The signs a lab stands by its road, each on the verge just off the tar,
 * facing the traffic it is for: on your side toward you (you drive toward
 * +x), across the road toward the oncoming side. `far` and `near` are the
 * tar's edges (z, m). Each waits for its own small picture, so the road
 * never waits for a sign.
 */
export function RoadSigns({
  spots,
  far,
  near,
  tier,
}: {
  spots: readonly RoadSignSpot[];
  far: number;
  near: number;
  tier: BoardTier;
}) {
  return (
    <React.Suspense fallback={null}>
      {spots.map((spot, i) => {
        const across = spot.side === "across";
        return (
          <ChartSign
            key={`${spot.slug}-${i}`}
            slug={spot.slug}
            position={[spot.x, 0, across ? near + 1.2 : far - 1.2]}
            // Facing -x (toward you coming) or +x (toward the other side).
            rotation={across ? Math.PI / 2 : -Math.PI / 2}
            width={spot.width}
            clearance={spot.clearance}
            caption={
              spot.caption === false
                ? undefined
                : (spot.caption ?? LAB_SIGNS[spot.slug].name)
            }
            tier={tier}
          />
        );
      })}
    </React.Suspense>
  );
}
