/**
 * What chapter 5's cabin sees through its glass (owner, 2026-12-05: "slight
 * promo, say 2 billboards outside the car"): a quiet tarred road with the
 * car parked in the left lane, grass either side, and two roadside
 * hoardings ahead.
 *
 * - On the left verge, the learner's side of the road: the paid
 *   promotion's billboard when the visit's one ad touch is a billboard
 *   (free learners only, `useLessonSceneAd`), else the visit's driving
 *   school (`liveryDecided`: the school of a running pass, else the
 *   sponsoring schools in turn), its classroom banner, or its logo and
 *   name on its colours when it has no banner.
 * - On the far verge: DriveRush, drawn here from the brand mark.
 *
 * Frame: the cabin file's (metres, nose down -z, ground at y = 0, the car's
 * middle at the origin, the driver on +x).
 */
import * as React from "react";
import * as THREE from "three";

import { TEXTURES } from "~/components/lesson/world3d/world-assets.gen";
import type { Sponsor } from "~/lib/board/school-catalog";
import {
  D_PATH,
  MARK_COLORS,
  MARK_HEIGHT,
  MARK_WIDTH,
  R_GRADIENT,
  R_PATH,
} from "~/lib/brand-mark";
import type { Promo } from "~/lib/promos/types";
import { useSturdyTexture } from "~/lib/three/use-sturdy-texture";

import { adPictureOrNone } from "../world3d/scene-ad";

/** The road: the car's lane is centred on x = 0, the far lane beyond it. */
const LANE = 3.5;
const ROAD = { left: -LANE / 2, right: LANE * 1.5, near: 12, far: -260 };

/** Where each hoarding stands and how it is turned toward the driver. */
const SPOTS = {
  near: { x: -4.8, z: -15, turn: 0.34 },
  far: { x: 6.4, z: -24, turn: -0.3 },
} as const;

/** A hoarding's face (metres) and how high its foot stands. */
const FACE_W = 6;
const LIFT = 1.7;

export type BillboardArt = {
  /** A picture to show, as a texture once loaded. */
  texture: THREE.Texture | null;
  /** Width over height of the picture. */
  aspect: number;
};

export function CabinOutside({
  school,
  ad,
}: {
  school: Sponsor | null;
  ad: Promo | null;
}) {
  return (
    <group>
      <Ground />
      <React.Suspense fallback={null}>
        <NearBoard school={school} ad={ad} />
      </React.Suspense>
      <DriveRushBoard />
    </group>
  );
}

function Ground() {
  const [tar, grass] = useSturdyTexture([
    TEXTURES.tar.colour,
    TEXTURES.grass.colour,
  ]);
  const surfaces = React.useMemo(() => {
    const tiled = (texture: THREE.Texture, x: number, y: number) => {
      const t = texture.clone();
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(x, y);
      t.needsUpdate = true;
      return t;
    };
    const roadLength = ROAD.near - ROAD.far;
    const roadWidth = ROAD.right - ROAD.left;
    return {
      tar: new THREE.MeshStandardMaterial({
        map: tiled(tar!, roadWidth / 4, roadLength / 4),
        roughness: 0.95,
      }),
      grass: new THREE.MeshStandardMaterial({
        map: tiled(grass!, 120, 120),
        color: "#c4d49c",
        roughness: 1,
      }),
      paint: new THREE.MeshStandardMaterial({
        color: "#f1efe6",
        roughness: 0.8,
      }),
    };
  }, [tar, grass]);
  React.useEffect(
    () => () => {
      for (const m of Object.values(surfaces)) {
        m.map?.dispose();
        m.dispose();
      }
    },
    [surfaces],
  );
  const length = ROAD.near - ROAD.far;
  const dashes = React.useMemo(() => {
    const out: number[] = [];
    for (let z = ROAD.near - 2; z > ROAD.far; z -= 9) out.push(z);
    return out;
  }, []);
  return (
    <group>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -0.01, -150]}
        material={surfaces.grass}
      >
        <planeGeometry args={[600, 600]} />
      </mesh>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[(ROAD.left + ROAD.right) / 2, 0, ROAD.near - length / 2]}
        material={surfaces.tar}
      >
        <planeGeometry args={[ROAD.right - ROAD.left, length]} />
      </mesh>
      {/* The broken line between the lanes. */}
      {dashes.map((z) => (
        <mesh
          key={z}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[LANE / 2, 0.004, z]}
          material={surfaces.paint}
        >
          <planeGeometry args={[0.12, 3]} />
        </mesh>
      ))}
    </group>
  );
}

/** The near hoarding: the promotion, else the school. */
function NearBoard({
  school,
  ad,
}: {
  school: Sponsor | null;
  ad: Promo | null;
}) {
  const adArt = React.use(adPictureOrNone(ad?.billboard?.src));
  const banner = React.use(
    adPictureOrNone(adArt ? null : school?.room?.banner.hi),
  );
  const logo = React.use(
    adPictureOrNone(adArt || banner ? null : school?.logo.full),
  );
  const schoolCard = useSchoolCard(adArt || banner ? null : school, logo);
  const art: BillboardArt | null = adArt
    ? { texture: adArt, aspect: 3 }
    : banner
      ? { texture: banner, aspect: aspectOf(banner, 16 / 3) }
      : schoolCard;
  if (!art?.texture) return null;
  return <Hoarding art={art} spot={SPOTS.near} />;
}

function DriveRushBoard() {
  const art = useDriveRushCard();
  if (!art.texture) return null;
  return <Hoarding art={art} spot={SPOTS.far} />;
}

const aspectOf = (texture: THREE.Texture, fallback: number) => {
  const image = texture.image as { width?: number; height?: number } | null;
  return image?.width && image.height ? image.width / image.height : fallback;
};

/** A roadside hoarding: two steel legs, a dark frame and the picture. */
export function Hoarding({
  art,
  spot,
}: {
  art: BillboardArt;
  spot: { x: number; z: number; turn: number };
}) {
  const h = FACE_W / art.aspect;
  const made = React.useMemo(
    () => ({
      steel: new THREE.MeshStandardMaterial({
        color: "#8b9096",
        roughness: 0.55,
        metalness: 0.6,
      }),
      frame: new THREE.MeshStandardMaterial({
        color: "#2a2d33",
        roughness: 0.7,
      }),
      face: new THREE.MeshStandardMaterial({
        map: art.texture,
        roughness: 0.8,
      }),
    }),
    [art.texture],
  );
  React.useEffect(
    () => () => {
      for (const m of Object.values(made)) m.dispose();
    },
    [made],
  );
  return (
    <group position={[spot.x, 0, spot.z]} rotation={[0, spot.turn, 0]}>
      {[-FACE_W * 0.32, FACE_W * 0.32].map((dx) => (
        <mesh
          key={dx}
          position={[dx, (LIFT + h / 2) / 2, -0.08]}
          material={made.steel}
        >
          <boxGeometry args={[0.16, LIFT + h / 2, 0.16]} />
        </mesh>
      ))}
      <mesh position={[0, LIFT + h / 2, -0.12]} material={made.frame}>
        <boxGeometry args={[FACE_W + 0.24, h + 0.24, 0.1]} />
      </mesh>
      <mesh position={[0, LIFT + h / 2, -0.06]} material={made.face}>
        <planeGeometry args={[FACE_W, h]} />
      </mesh>
    </group>
  );
}

// ---- pictures drawn here ------------------------------------------------------

/** A 3:1 card drawn on a canvas, made into a texture, freed when done. */
function useCanvasCard(
  draw: ((g: CanvasRenderingContext2D, w: number, h: number) => void) | null,
  deps: React.DependencyList,
): BillboardArt {
  const texture = React.useMemo(() => {
    if (!draw || typeof document === "undefined") return null;
    const w = 1536;
    const h = 512;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const g = canvas.getContext("2d");
    if (!g) return null;
    draw(g, w, h);
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
    // The caller lists what its drawing depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  React.useEffect(() => () => texture?.dispose(), [texture]);
  return { texture, aspect: 3 };
}

/** A school with no banner: its logo and name on its own colours. */
function useSchoolCard(
  school: Sponsor | null,
  logo: THREE.Texture | null,
): BillboardArt | null {
  const art = useCanvasCard(
    school
      ? (g, w, h) => {
          g.fillStyle = "#ffffff";
          g.fillRect(0, 0, w, h);
          g.fillStyle = school.colors.paint;
          g.fillRect(0, h * 0.82, w, h * 0.18);
          const image = logo?.image as CanvasImageSource | undefined;
          let x = w * 0.06;
          if (image) {
            const size = h * 0.56;
            g.drawImage(image, x, h * 0.13, size, size);
            x += size + w * 0.04;
          }
          g.fillStyle = school.colors.ink;
          g.font = `700 ${h * 0.17}px "Inter Tight", system-ui, sans-serif`;
          g.textBaseline = "middle";
          g.fillText(school.school, x, h * 0.34, w - x - w * 0.05);
          g.font = `500 ${h * 0.1}px "Inter Tight", system-ui, sans-serif`;
          g.fillText("Driving lessons", x, h * 0.56, w - x - w * 0.05);
        }
      : null,
    [school, logo],
  );
  return school ? art : null;
}

/** DriveRush's own board: the mark, the name and the address. */
function useDriveRushCard(): BillboardArt {
  return useCanvasCard((g, w, h) => {
    g.fillStyle = "#0e1014";
    g.fillRect(0, 0, w, h);
    // The mark on the dark: a cream D, a red R.
    const scale = (h * 0.5) / MARK_HEIGHT;
    g.save();
    g.translate(w * 0.07, h * 0.25);
    g.scale(scale, scale);
    g.fillStyle = MARK_COLORS.dark.d;
    g.fill(new Path2D(D_PATH), "evenodd");
    const red = g.createLinearGradient(
      MARK_WIDTH * R_GRADIENT.x1,
      MARK_HEIGHT * R_GRADIENT.y1,
      MARK_WIDTH * R_GRADIENT.x2,
      MARK_HEIGHT * R_GRADIENT.y2,
    );
    red.addColorStop(0, MARK_COLORS.dark.r[0]);
    red.addColorStop(1, MARK_COLORS.dark.r[1]);
    g.fillStyle = red;
    g.fill(new Path2D(R_PATH));
    g.restore();
    const x = w * 0.07 + MARK_WIDTH * scale + w * 0.05;
    g.fillStyle = "#f4efe2";
    g.textBaseline = "middle";
    g.font = `400 ${h * 0.26}px "Instrument Serif", Georgia, serif`;
    g.fillText("DriveRush", x, h * 0.4);
    g.fillStyle = "#c9c4b8";
    g.font = `500 ${h * 0.085}px "Inter Tight", system-ui, sans-serif`;
    g.fillText("Learn to drive on your phone. driverush.ke", x, h * 0.66);
  }, []);
}
