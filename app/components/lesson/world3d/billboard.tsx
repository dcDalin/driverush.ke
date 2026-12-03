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
import { seesPromotions, useEntitlement } from "~/lib/auth/entitlement";
import { usePromos } from "~/lib/promos/store";
import { adsFor, pickByWeight, type Promo } from "~/lib/promos/types";

import { promosOff } from "./livery";

const PATIENCE = 8000;
const pictures = new Map<string, Promise<THREE.Texture | null>>();
const loader = new THREE.TextureLoader().setCrossOrigin("anonymous");

function picture(url: string): Promise<THREE.Texture | null> {
  let p = pictures.get(url);
  if (!p) {
    p = Promise.race([
      loader.loadAsync(url).then((t) => {
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 8;
        return t;
      }),
      new Promise<null>((done) =>
        window.setTimeout(() => done(null), PATIENCE),
      ),
    ]).catch(() => null);
    pictures.set(url, p);
  }
  return p;
}

/** One roll per page visit: every scene in a lesson shows the same ad. */
let roll: number | null = null;

/** The ad a street scene's hoarding shows for this learner, if any. */
export function useBillboardAd(): Promo | null {
  const entitlement = useEntitlement();
  const list = usePromos();
  return React.useMemo(() => {
    if (!seesPromotions(entitlement) || promosOff()) return null;
    roll ??= Math.random();
    return pickByWeight(
      adsFor(list, "billboard").filter((p) => p.billboard),
      roll,
    );
  }, [entitlement, list]);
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
  const art = ad.billboard ? React.use(picture(ad.billboard.src)) : null;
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
