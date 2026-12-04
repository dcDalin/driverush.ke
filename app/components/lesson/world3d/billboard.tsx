/**
 * A roadside hoarding in a street scene, carrying a paid advertisement
 * (owner, 2026-12-03): two steel legs, a frame and the ad's 3:1 picture,
 * standing back from the far verge where it is in view but never in the
 * lesson's way. Only learners with no pass running see one
 * (`seesPromotions`), one ad per scene visit, drawn by weight; the scene
 * waits for its picture behind the loader, at most 8 s, then goes without.
 */
import * as React from "react";
import * as THREE from "three";

import { analytics } from "~/lib/analytics";
import type { Promo } from "~/lib/promos/types";

import { adPicture, type LessonAdPlace, useLessonSceneAd } from "./scene-ad";

/**
 * The ad a street scene's hoarding shows for this learner, if any: only
 * when the visit's one ad touch is the hoarding (`scene-ad.ts`), else it
 * is on a duka's name board.
 */
export function useBillboardAd(
  places?: readonly LessonAdPlace[],
): Promo | null {
  const ad = useLessonSceneAd(places);
  return ad?.slot === "billboard" ? ad.promo : null;
}

/** Board size in metres (3:1, as the picture), and how high its foot stands. */
const W = 6;
const H = 2;
const LIFT = 3.4;

export function Billboard({
  ad,
  x,
  z,
  lesson,
}: {
  ad: Promo;
  /** Where it stands (metres), facing the camera (+z). */
  x: number;
  z: number;
  lesson?: string;
}) {
  const art = ad.billboard ? React.use(adPicture(ad.billboard.src)) : null;
  const made = React.useMemo(() => {
    const steel = new THREE.MeshStandardMaterial({
      color: "#8b9096",
      roughness: 0.55,
      metalness: 0.6,
    });
    const frame = new THREE.MeshStandardMaterial({
      color: "#2a2d33",
      roughness: 0.7,
    });
    const face = new THREE.MeshStandardMaterial({
      map: art,
      color: art ? "#ffffff" : ad.colors.paint,
      roughness: 0.8,
    });
    return { steel, frame, face };
  }, [art, ad.colors.paint]);
  React.useEffect(() => {
    if (!art) return;
    analytics.promoShown({ promo: ad.slug, place: "billboard", lesson });
  }, [art, ad.slug, lesson]);
  if (!art) return null;
  return (
    <group position={[x, 0, z]}>
      {[-W * 0.32, W * 0.32].map((dx) => (
        <mesh
          key={dx}
          position={[dx, LIFT / 2, -0.05]}
          material={made.steel}
          castShadow
        >
          <boxGeometry args={[0.18, LIFT, 0.18]} />
        </mesh>
      ))}
      <mesh
        position={[0, LIFT + H / 2, -0.12]}
        material={made.frame}
        castShadow
      >
        <boxGeometry args={[W + 0.3, H + 0.3, 0.12]} />
      </mesh>
      <mesh position={[0, LIFT + H / 2, -0.05]} material={made.face}>
        <planeGeometry args={[W, H]} />
      </mesh>
    </group>
  );
}
