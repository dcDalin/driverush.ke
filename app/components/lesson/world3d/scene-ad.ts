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

/**
 * No picture, already settled: what a scene thing without an ad reads, so
 * it calls `use()` on every render whether its ad comes or goes (an ad
 * claimed by one duka can move to another while the first waits, and a
 * `use()` that is skipped on the retry is an error).
 */
export const NO_PICTURE: Promise<THREE.Texture | null> = Object.assign(
  Promise.resolve(null),
  { status: "fulfilled", value: null },
);

/** An ad's picture, or no picture, always through the same `use()`. */
export function adPictureOrNone(
  url: string | null | undefined,
): Promise<THREE.Texture | null> {
  return url ? adPicture(url) : NO_PICTURE;
}

/** One roll per page visit: every scene in a lesson shows the same ad. */
let roll: number | null = null;

/** The places a lesson's street scenes have for an ad: one of them is used. */
export const LESSON_AD_PLACES = ["billboard", "shop_board"] as const;
export type LessonAdPlace = (typeof LESSON_AD_PLACES)[number];

/**
 * The places the scene on screen has room for: a street whose buildings
 * are all houses has no duka board, so its ad is drawn on the hoarding
 * (never rolled onto a board the scene does not have, and lost). Set by
 * the scene (`street-world.tsx`, `lab-road.tsx`).
 */
export const LessonAdPlaces =
  React.createContext<readonly LessonAdPlace[]>(LESSON_AD_PLACES);

/** Whether buildings of these kinds have a name board for an ad. */
export function placesForBuildings(
  kinds: readonly string[],
  hoarding: boolean,
): readonly LessonAdPlace[] {
  const board = kinds.some((k) => k !== "house");
  if (hoarding) return board ? LESSON_AD_PLACES : HOARDING_ONLY;
  return board ? BOARD_ONLY : NONE;
}
const HOARDING_ONLY = ["billboard"] as const;
const BOARD_ONLY = ["shop_board"] as const;
const NONE = [] as const;

/** The one ad this page visit's scenes carry, and where. */
export function useLessonSceneAd(
  /** The scene's places, when the caller sits above its `LessonAdPlaces`. */
  places?: readonly LessonAdPlace[],
): SceneAd | null {
  const entitlement = useEntitlement();
  const list = usePromos();
  const fromScene = React.use(LessonAdPlaces);
  const room = places ?? fromScene;
  return React.useMemo(() => {
    const sees = seesPromotions(entitlement);
    const off = promosOff();
    if (!sees || off) return null;
    roll ??= Math.random();
    return pickSceneAd(list, { places: room, sees, off, roll });
  }, [entitlement, list, room]);
}
