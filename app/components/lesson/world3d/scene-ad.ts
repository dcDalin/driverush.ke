/**
 * The lesson scenes' one ad touch (owner, 2026-12-03; the picker is
 * `~/lib/promos/scene-ad`): a page visit rolls once, and every street
 * scene in it carries that ad on its hoarding (`billboard.tsx`) or on one
 * duka's name board (`dukas.tsx`), never both. Free learners only
 * (`seesPromotions`); none with `?promos=off`, so the stills never carry
 * one. The scene waits for the picture behind its loader, at most 8 s.
 */
import * as React from "react";
import * as THREE from "three";

import { seesPromotions, useEntitlement } from "~/lib/auth/entitlement";
import { pickSceneAd, type SceneAd } from "~/lib/promos/scene-ad";
import { usePromos } from "~/lib/promos/store";

import { promosOff } from "./livery";

const PATIENCE = 8000;
const pictures = new Map<string, Promise<THREE.Texture | null>>();
const loader = new THREE.TextureLoader().setCrossOrigin("anonymous");

/** An ad's picture as a texture, or null when it will not come in time. */
export function adPicture(url: string): Promise<THREE.Texture | null> {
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

/** The places a lesson's street scenes have for an ad: one of them is used. */
const PLACES = ["billboard", "shop_board"] as const;

/** The one ad this page visit's scenes carry, and where. */
export function useLessonSceneAd(): SceneAd | null {
  const entitlement = useEntitlement();
  const list = usePromos();
  return React.useMemo(() => {
    const sees = seesPromotions(entitlement);
    const off = promosOff();
    if (!sees || off) return null;
    roll ??= Math.random();
    return pickSceneAd(list, { places: PLACES, sees, off, roll });
  }, [entitlement, list]);
}
