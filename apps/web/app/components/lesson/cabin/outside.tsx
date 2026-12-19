/**
 * What chapter 5's cabin sees through its glass (owner, 2026-12-05): the
 * car parked in a driving school's practice yard, and two billboards across
 * the yard ("slight promo").
 *
 * - The yard is a photograph, Poly Haven's "Driving School" (CC0),
 *   projected onto the ground round the car (three's `GroundedSkybox`);
 *   it lights the cabin too (drei `Environment map`).
 * - The billboards are a real one, Jotrain Models' steel billboard (CC BY,
 *   `BILLBOARD_FILE`), twice over. The nearer one carries the paid
 *   promotion when the visit's one ad touch is a billboard (free learners
 *   only, `useLessonSceneAd`), else the visit's driving school
 *   (`liveryDecided`: the school of a running pass, else the sponsoring
 *   schools in turn), its banner, or its logo and name. The other carries
 *   DriveRush, drawn here from the brand mark.
 *
 * Frame: the cabin file's (metres, nose down -z, ground at y = 0, the car's
 * middle at the origin, the driver on +x).
 */
import { Clone, Environment } from "@react-three/drei";
import { extend, type ThreeElement } from "@react-three/fiber";
import { useSturdyTexture } from "@workspace/board-3d/use-sturdy-texture";
import * as React from "react";
import * as THREE from "three";
import { GroundedSkybox } from "three/examples/jsm/objects/GroundedSkybox.js";

import type { BoardTier } from "~/lib/board/quality";
import type { Sponsor } from "~/lib/board/school-catalog";
import {
  D_PATH,
  MARK_COLORS,
  MARK_HEIGHT,
  MARK_WIDTH,
  R_GRADIENT,
  R_PATH,
} from "~/lib/brand-mark";
import { BILLBOARD_FILE, YARD_FILES } from "~/lib/lesson/cabin/cabin-files.gen";
import type { Promo } from "~/lib/promos/types";
import { useAnyModel } from "~/lib/three/use-model";

import { canvasTexture } from "../world3d/canvas-texture";
import { adPictureOrNone } from "../world3d/scene-ad";

/**
 * How high the yard's camera stood, and how far its ground reaches before
 * it turns to sky (`GroundedSkybox`, in metres).
 */
const YARD_GROUND = { height: 1.7, radius: 140 };

/**
 * The yard photo's sun: 33° up, behind the car and to its right (found as
 * the photo's brightest point; three's equirectangular mapping).
 */
const SUN: readonly [number, number, number] = [0.68, 0.54, 0.5];

/** Where each billboard stands, and how it is turned toward the car. */
const SPOTS = {
  near: { x: -16, z: -58, turn: 0.22 },
  far: { x: 19, z: -78, turn: -0.24 },
} as const;

type Spot = { x: number; z: number; turn: number };
type Picture = CanvasImageSource & { width: number; height: number };

export function CabinOutside({
  school,
  ad,
  tier,
  dusk = false,
}: {
  school: Sponsor | null;
  ad: Promo | null;
  tier: BoardTier;
  /**
   * The yard at dusk, for the lights' labs: the photo dimmed and cooled,
   * its light low, no sun, so the headlamps and tell-tales show as they
   * do in the evening.
   */
  dusk?: boolean;
}) {
  return (
    <>
      {!dusk && <Sunlight shadows={tier === "high"} />}
      <CarOnTheGround sunShadow={!dusk && tier === "high"} />
      <React.Suspense fallback={null}>
        <Yard tier={tier} dusk={dusk} />
      </React.Suspense>
      <React.Suspense fallback={null}>
        <Billboards school={school} ad={ad} />
      </React.Suspense>
    </>
  );
}

/**
 * The yard photo round the car. drei reads a .webp panorama as an HDR gain
 * map (and its `ground` loads its own files), so this one is loaded as a
 * plain picture, lights the scene as `map` and is drawn by a
 * `GroundedSkybox`.
 */
function Yard({ tier, dusk }: { tier: BoardTier; dusk: boolean }) {
  const photo = useSturdyTexture(YARD_FILES[tier]);
  const yard = React.useMemo(() => {
    const t = photo.clone();
    t.mapping = THREE.EquirectangularReflectionMapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  }, [photo]);
  React.useEffect(() => () => yard.dispose(), [yard]);
  return (
    <>
      {/* A plain photo lights less than an HDR would, and the cabin's baked
          shade takes some away: brighter, to match. */}
      <Environment map={yard} environmentIntensity={dusk ? 0.22 : 1.9} />
      <groundedSkybox
        args={[yard, YARD_GROUND.height, YARD_GROUND.radius]}
        position={[0, YARD_GROUND.height - 0.01, 0]}
        material-color={dusk ? "#2b3240" : "#ffffff"}
      />
    </>
  );
}

// three's own projected sky, as a JSX element (`<groundedSkybox>`).
extend({ GroundedSkybox });
declare module "@react-three/fiber" {
  // Adding to R3F's own list of elements needs an interface.
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions
  interface ThreeElements {
    groundedSkybox: ThreeElement<typeof GroundedSkybox>;
  }
}

/**
 * The car standing on the yard, not floating over it: the photo's ground
 * takes no shadows, so a soft dark patch lies under the car (the shade
 * the sky cannot reach), and on the high tier a ground that shows only
 * shadows catches the sun's.
 */
function CarOnTheGround({ sunShadow }: { sunShadow: boolean }) {
  const shade = React.useMemo(() => {
    const t = canvasTexture(128, 256, (g, c) => {
      const r = g.createRadialGradient(64, 128, 10, 64, 128, 128);
      r.addColorStop(0, "rgba(0,0,0,0.85)");
      r.addColorStop(0.55, "rgba(0,0,0,0.55)");
      r.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = r;
      g.fillRect(0, 0, c.width, c.height);
    });
    return t;
  }, []);
  React.useEffect(() => () => shade.dispose(), [shade]);
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, 0]}>
        <planeGeometry args={[2.3, 5.0]} />
        <meshBasicMaterial map={shade} transparent depthWrite={false} />
      </mesh>
      {sunShadow && (
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, 0.004, 0]}
          receiveShadow
        >
          <planeGeometry args={[14, 14]} />
          <shadowMaterial opacity={0.38} transparent depthWrite={false} />
        </mesh>
      )}
    </>
  );
}

/**
 * The sun through the glass: a directional light from where the photo's
 * sun is, so grain and stitching catch it and the roof and pillars throw
 * their shade into the cabin (high tier; the cabin's meshes cast and take
 * shadows, the canvas has `shadows`).
 */
function Sunlight({ shadows }: { shadows: boolean }) {
  const far = 12;
  return (
    <directionalLight
      position={[SUN[0] * far, SUN[1] * far, SUN[2] * far]}
      intensity={2.4}
      color="#fff4e2"
      castShadow={shadows}
      shadow-mapSize={[2048, 2048]}
      shadow-bias={-0.0004}
      shadow-normalBias={0.02}
      shadow-camera-left={-3.6}
      shadow-camera-right={3.6}
      shadow-camera-top={3.6}
      shadow-camera-bottom={-3.6}
      shadow-camera-near={1}
      shadow-camera-far={30}
    />
  );
}

function Billboards({
  school,
  ad,
}: {
  school: Sponsor | null;
  ad: Promo | null;
}) {
  const model = useAnyModel(BILLBOARD_FILE);
  const face = (model.scene.children[0]?.userData.face ?? [11, 4.6]) as [
    number,
    number,
  ];
  const aspect = face[0] / face[1];
  const near = useNearArt(school, ad, aspect);
  const far = useDriveRushArt(aspect);
  return (
    <>
      {near && <Board scene={model.scene} art={near} spot={SPOTS.near} />}
      {far && <Board scene={model.scene} art={far} spot={SPOTS.far} />}
    </>
  );
}

/** One billboard with a picture on its face. */
function Board({
  scene,
  art,
  spot,
}: {
  scene: THREE.Object3D;
  art: THREE.Texture;
  spot: Spot;
}) {
  const face = React.useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: art,
        roughness: 0.7,
        metalness: 0,
      }),
    [art],
  );
  React.useEffect(() => () => face.dispose(), [face]);
  return (
    <Clone
      object={scene}
      position={[spot.x, 0, spot.z]}
      rotation={[0, spot.turn, 0]}
      inject={(object) =>
        object.parent?.name === "face" || object.name === "face" ? (
          <primitive object={face} attach="material" />
        ) : null
      }
    />
  );
}

// ---- the pictures ---------------------------------------------------------------

/**
 * A picture for a billboard's face, drawn at the face's own shape; the
 * face's UVs read glTF's way, so `flipY` is off.
 */
function useFaceArt(
  aspect: number,
  draw: ((g: CanvasRenderingContext2D, w: number, h: number) => void) | null,
  deps: React.DependencyList,
): THREE.Texture | null {
  const texture = React.useMemo(() => {
    if (!draw || typeof document === "undefined") return null;
    const w = 2048;
    const h = Math.round(w / aspect);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const g = canvas.getContext("2d");
    if (!g) return null;
    draw(g, w, h);
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.flipY = false;
    t.anisotropy = 8;
    return t;
    // The caller lists what its drawing depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aspect, ...deps]);
  React.useEffect(() => () => texture?.dispose(), [texture]);
  return texture;
}

/** A picture laid on the face whole, on `paint` where it runs short. */
function fitted(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  image: Picture,
  paint: string,
) {
  g.fillStyle = paint;
  g.fillRect(0, 0, w, h);
  const k = Math.min(w / image.width, h / image.height);
  const iw = image.width * k;
  const ih = image.height * k;
  g.drawImage(image, (w - iw) / 2, (h - ih) / 2, iw, ih);
}

const imageOf = (texture: THREE.Texture | null): Picture | null =>
  (texture?.image as Picture | undefined) ?? null;

/** The nearer billboard: the promotion, else the school. */
function useNearArt(
  school: Sponsor | null,
  ad: Promo | null,
  aspect: number,
): THREE.Texture | null {
  const adArt = imageOf(React.use(adPictureOrNone(ad?.billboard?.src)));
  const banner = imageOf(
    React.use(adPictureOrNone(adArt ? null : school?.room?.banner.hi)),
  );
  const logo = imageOf(
    React.use(adPictureOrNone(adArt || banner ? null : school?.logo.full)),
  );
  let draw:
    ((g: CanvasRenderingContext2D, w: number, h: number) => void) | null = null;
  if (adArt && ad) {
    draw = (g, w, h) => fitted(g, w, h, adArt, ad.colors.paint);
  } else if (banner && school) {
    draw = (g, w, h) => fitted(g, w, h, banner, school.colors.paint);
  } else if (school) {
    // A school with no banner: its logo and name on white, its colour
    // along the foot.
    draw = (g, w, h) => {
      g.fillStyle = "#ffffff";
      g.fillRect(0, 0, w, h);
      g.fillStyle = school.colors.paint;
      g.fillRect(0, h * 0.84, w, h * 0.16);
      let x = w * 0.06;
      if (logo) {
        const size = h * 0.56;
        g.drawImage(logo, x, h * 0.14, size, size);
        x += size + w * 0.04;
      }
      g.fillStyle = school.colors.ink;
      g.textBaseline = "middle";
      g.font = `700 ${h * 0.16}px "Inter Tight", system-ui, sans-serif`;
      g.fillText(school.school, x, h * 0.36, w - x - w * 0.05);
      g.font = `500 ${h * 0.09}px "Inter Tight", system-ui, sans-serif`;
      g.fillText("Driving lessons", x, h * 0.58, w - x - w * 0.05);
    };
  }
  return useFaceArt(aspect, draw, [adArt, banner, logo, school, ad]);
}

/** DriveRush's own billboard: the mark, the name and the address. */
function useDriveRushArt(aspect: number): THREE.Texture | null {
  return useFaceArt(
    aspect,
    (g, w, h) => {
      g.fillStyle = "#0e1014";
      g.fillRect(0, 0, w, h);
      const scale = (h * 0.42) / MARK_HEIGHT;
      g.save();
      g.translate(w * 0.07, h * 0.29);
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
      g.font = `400 ${h * 0.24}px "Instrument Serif", Georgia, serif`;
      g.fillText("DriveRush", x, h * 0.42);
      g.fillStyle = "#c9c4b8";
      g.font = `500 ${h * 0.08}px "Inter Tight", system-ui, sans-serif`;
      g.fillText("Learn to drive on your phone. driverush.ke", x, h * 0.66);
    },
    [],
  );
}
