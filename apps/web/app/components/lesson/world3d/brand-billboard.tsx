/**
 * A roadside billboard in a lesson scene (owner, 2026-12-05: "implement
 * billboards etc where we subtly push the brand"): Jotrain Models' steel
 * billboard (CC BY 4.0, `BILLBOARD_FILE`, the cabin's own), standing back
 * from the road where it is in view but never in the lesson's way. What it
 * carries, first that is there:
 *
 *  1. the visit's paid promotion, when its one ad touch is a billboard
 *     (free learners only, `useLessonSceneAd`);
 *  2. the visit's driving school (`liveryDecided`: the school of a running
 *     pass, else the sponsoring schools in turn): its classroom banner, or
 *     its logo and name on white;
 *  3. DriveRush itself: the mark, the name and the address. So a still
 *     (photographed with `?promos=off`) carries our own brand.
 *
 * `brand="driverush"` skips the school (a second board on a long road).
 * The model's own face has no picture layout, so the picture is a plane of
 * our own laid exactly over it. The picture rules are the cabin's
 * (`lesson/cabin/outside.tsx`).
 */
import * as React from "react";
import { useLocation } from "react-router";
import * as THREE from "three";

import { analytics } from "~/lib/analytics";
import type { BoardTier } from "~/lib/board/quality";
import type { Sponsor } from "~/lib/board/school-catalog";
import { sponsorShown } from "~/lib/board/sponsor-visit";
import {
  D_PATH,
  MARK_COLORS,
  MARK_HEIGHT,
  MARK_WIDTH,
  R_GRADIENT,
  R_PATH,
} from "~/lib/brand-mark";
import { BILLBOARD_FILE } from "~/lib/lesson/cabin/cabin-files.gen";
import type { Promo } from "~/lib/promos/types";
import { useAnyModel } from "~/lib/three/use-model";

import { liveryDecided } from "./livery";
import { stillData } from "./overlap-watch";
import {
  adPictureOrNone,
  type LessonAdPlace,
  useLessonSceneAd,
} from "./scene-ad";

/**
 * The ad a scene's billboard shows for this learner, if any: only when the
 * visit's one ad touch is the billboard (`scene-ad.ts`), else it is on a
 * duka's name board.
 */
export function useBillboardAd(
  places?: readonly LessonAdPlace[],
): Promo | null {
  const ad = useLessonSceneAd(places);
  return ad?.slot === "billboard" ? ad.promo : null;
}

/**
 * How a board stands to the road, as Kenyan roadside billboards do (owner,
 * 2026-12-05: "realistic billboard placement please, not just to push the
 * liveries"): never squared up to the camera, but to the traffic.
 *
 *  - In a town, on a plot behind the shops, its panel above their roofs;
 *    on open road, in the road reserve just past the shoulder. Never on a
 *    pavement, before a shopfront, or in the road.
 *  - Its face toward the traffic coming at it on its own side (Kenya keeps
 *    left: on the far verge, the traffic coming from the left, heading
 *    +x), turned in toward the road about 35° from square, so it reads
 *    from a distance and close by.
 *  - At least 10 m from a junction's mouth, a crossing or a stop line, so
 *    it never stands in a driver's sight line where it matters.
 *
 * `FACES_TRAFFIC` is that turn for a board on the far side of a road whose
 * near-side traffic heads +x (radians about the upright; 0 faces +z).
 */
export const FACES_TRAFFIC = -0.9;

/** Ten metres: the least a board stands from a junction, crossing or line (m). */
export const CLEAR_OF_JUNCTIONS = 10;

/**
 * A billboard that finds its own ad and lesson: for a scene with no say in
 * where the visit's ad goes (a junction, a crossing).
 */
export function SceneBillboard(
  props: Omit<React.ComponentProps<typeof BrandBillboard>, "ad" | "lesson">,
) {
  const ad = useBillboardAd();
  const { pathname } = useLocation();
  return <BrandBillboard {...props} ad={ad} lesson={pathname} />;
}

/** The model's face (m), and where its middle is, when the file does not say. */
const FACE = { w: 11.068, h: 4.586, x: 0, y: 9.938, z: 0.545 };

type Picture = CanvasImageSource & { width: number; height: number };
type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void;

export function BrandBillboard({
  x,
  z,
  turn = 0,
  scale = 0.55,
  ad = null,
  brand = "school",
  lit = false,
  tier,
  lesson,
}: {
  /** Where its pole stands (m). */
  x: number;
  z: number;
  /** Its turn about the upright (radians); 0 faces +z. */
  turn?: number;
  /** Of the real one's 12 m. */
  scale?: number;
  ad?: Promo | null;
  brand?: "school" | "driverush";
  /** At night: its face lit by its own floodlights, as real ones are. */
  lit?: boolean;
  tier: BoardTier;
  lesson?: string;
}) {
  const model = useAnyModel(BILLBOARD_FILE);
  const school = React.use(liveryDecided());
  const shown = brand === "school" ? school : null;
  // The steel without the model's own face (its shapes and material
  // shared with every copy).
  const made = React.useMemo(() => {
    const source = model.scene.getObjectByName("frame");
    const frame = source?.clone() ?? null;
    frame?.traverse((m) => {
      m.castShadow = true;
    });
    const face = model.scene.getObjectByName("face");
    const size = model.scene.getObjectByName("billboard-root")?.userData
      .face as unknown;
    const own =
      Array.isArray(size) && typeof size[0] === "number"
        ? { w: size[0] as number, h: size[1] as number }
        : null;
    return {
      frame,
      face: {
        w: own?.w ?? FACE.w,
        h: own?.h ?? FACE.h,
        x: face?.position.x ?? FACE.x,
        y: face?.position.y ?? FACE.y,
        z: face?.position.z ?? FACE.z,
      },
    };
  }, [model]);
  const art = useBoardArt(made.face.w / made.face.h, shown, ad);
  React.useEffect(() => {
    if (!art) return;
    if (art.kind === "ad" && ad) {
      analytics.promoShown({ promo: ad.slug, place: "billboard", lesson });
    } else if (art.kind === "school") {
      sponsorShown(shown, "billboard");
    }
  }, [art, ad, shown, lesson]);
  const frame = made.frame;
  React.useEffect(() => {
    frame?.traverse((m) => {
      m.castShadow = tier === "high";
    });
  }, [frame, tier]);
  if (!frame || !art) return null;
  return (
    <group position={[x, 0, z]} rotation-y={turn}>
      {/* What the scenes' overlap check knows of it: its pole. */}
      <group userData={stillData("billboard", { r: 0.45 * scale })} />
      <group scale={scale}>
        <primitive object={frame} dispose={null} />
        <mesh position={[made.face.x, made.face.y, made.face.z + 0.02]}>
          <planeGeometry args={[made.face.w, made.face.h]} />
          <meshStandardMaterial
            map={art.texture}
            roughness={0.7}
            metalness={0}
            emissive={lit ? "#fff4dc" : "#000000"}
            emissiveMap={lit ? art.texture : null}
            emissiveIntensity={lit ? 0.55 : 0}
          />
        </mesh>
      </group>
    </group>
  );
}

// ---- the pictures ---------------------------------------------------------------

/** A picture on the face, drawn at the face's own shape. */
function useFaceArt(
  aspect: number,
  draw: Draw | null,
  deps: React.DependencyList,
): THREE.Texture | null {
  const texture = React.useMemo(() => {
    if (!draw || typeof document === "undefined") return null;
    const w = 1536;
    const h = Math.round(w / aspect);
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

/** The board's picture: the promotion, else the school, else DriveRush. */
function useBoardArt(
  aspect: number,
  school: Sponsor | null,
  ad: Promo | null,
): { texture: THREE.Texture; kind: "ad" | "school" | "driverush" } | null {
  const adArt = imageOf(React.use(adPictureOrNone(ad?.billboard?.src)));
  const banner = imageOf(
    React.use(adPictureOrNone(adArt ? null : school?.room?.banner.hi)),
  );
  const logo = imageOf(
    React.use(adPictureOrNone(adArt || banner ? null : school?.logo.full)),
  );
  let kind: "ad" | "school" | "driverush" = "driverush";
  let draw: Draw = drawDriveRush;
  if (adArt && ad) {
    kind = "ad";
    draw = (g, w, h) => fitted(g, w, h, adArt, ad.colors.paint);
  } else if (banner && school) {
    kind = "school";
    draw = (g, w, h) => fitted(g, w, h, banner, school.colors.paint);
  } else if (school) {
    kind = "school";
    // A school with no banner: its logo and name on white, its colour
    // along the foot.
    draw = (g, w, h) => {
      g.fillStyle = "#ffffff";
      g.fillRect(0, 0, w, h);
      g.fillStyle = school.colors.paint;
      g.fillRect(0, h * 0.84, w, h * 0.16);
      let left = w * 0.06;
      if (logo) {
        const size = h * 0.56;
        g.drawImage(logo, left, h * 0.14, size, size);
        left += size + w * 0.04;
      }
      g.fillStyle = school.colors.ink;
      g.textBaseline = "middle";
      g.font = `700 ${h * 0.16}px "Inter Tight", system-ui, sans-serif`;
      g.fillText(school.school, left, h * 0.36, w - left - w * 0.05);
      g.font = `500 ${h * 0.09}px "Inter Tight", system-ui, sans-serif`;
      g.fillText("Driving lessons", left, h * 0.58, w - left - w * 0.05);
    };
  }
  const texture = useFaceArt(aspect, draw, [adArt, banner, logo, school, ad]);
  return texture ? { texture, kind } : null;
}

/** DriveRush's own board: the mark, the name and the address. */
function drawDriveRush(g: CanvasRenderingContext2D, w: number, h: number) {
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
}
