/**
 * What chapter 5's cabin sees through its glass (owner, 2026-12-05): the
 * car parked in a driving school's practice yard, and two billboards across
 * the yard ("slight promo").
 *
 * - The yard is a photograph, Poly Haven's "Driving School" (CC0),
 *   projected onto the ground round the car (drei `Environment ground`);
 *   it lights the cabin too.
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
import * as React from "react";
import * as THREE from "three";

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
import { useSturdyTexture } from "~/lib/three/use-sturdy-texture";

import { adPictureOrNone } from "../world3d/scene-ad";

/**
 * How high the yard's camera stood, and how far its ground reaches before
 * it turns to sky (drei's `ground`, in metres).
 */
const YARD_GROUND = { height: 1.7, radius: 140, scale: 260 };

/** Where each billboard stands, and how it is turned toward the car. */
const SPOTS = {
  near: { x: -16, z: -58, turn: 0.22 },
  far: { x: 26, z: -76, turn: -0.3 },
} as const;

type Spot = { x: number; z: number; turn: number };
type Picture = CanvasImageSource & { width: number; height: number };

export function CabinOutside({
  school,
  ad,
  tier,
}: {
  school: Sponsor | null;
  ad: Promo | null;
  tier: BoardTier;
}) {
  return (
    <>
      <React.Suspense fallback={null}>
        <Yard tier={tier} />
      </React.Suspense>
      <React.Suspense fallback={null}>
        <Billboards school={school} ad={ad} />
      </React.Suspense>
    </>
  );
}

/**
 * The yard photo round the car. drei reads a .webp panorama as an HDR gain
 * map, so this one is loaded as a plain picture and handed over as `map`.
 */
function Yard({ tier }: { tier: BoardTier }) {
  const photo = useSturdyTexture(YARD_FILES[tier]);
  const yard = React.useMemo(() => {
    const t = photo.clone();
    t.mapping = THREE.EquirectangularReflectionMapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  }, [photo]);
  React.useEffect(() => () => yard.dispose(), [yard]);
  return <Environment map={yard} background ground={YARD_GROUND} />;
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
