/**
 * One ad touch per scene (owner, 2026-12-03): paid ads are shown to free
 * learners only, tastefully, and a scene carries at most one of them
 * besides the learner's car (whose livery is its own thing). A scene names
 * the places it has room for (a street: a hoarding and a duka's name
 * board; the board: the line-up's roof boards and the classroom banner)
 * and this picks one promotion in one of them, by weight, or none.
 *
 * Every part of a scene asks with the same places and the same roll, so
 * they all agree on the one touch: the hoarding shows only when the pick
 * is `billboard`, a duka's board only when it is `shop_board`.
 *
 *   const ad = pickSceneAd(promos, {
 *     places: ["billboard", "shop_board"],
 *     sees: seesPromotions(entitlement),
 *     off: promosOff(),
 *     roll,
 *   });
 *   if (ad?.slot === "shop_board") ad.promo.shopBoard.src
 */
import {
  pickByWeight,
  type Promo,
  type PromoImage,
  type PromoSlot,
} from "./types";

export type SceneAd = { promo: Promo; slot: PromoSlot };

/** Whether a promotion has the picture a place draws (`private.promo_slot_media`). */
export function hasPicture(promo: Promo, slot: PromoSlot): boolean {
  switch (slot) {
    case "billboard":
      return Boolean(promo.billboard);
    case "shop_board":
      return Boolean(promo.shopBoard);
    case "roof_board":
      return Boolean(promo.topBoard);
    case "board_room_banner":
      return Boolean(promo.banner);
    case "lesson_card":
      return Boolean(promo.logo);
  }
}

/** The picture a place draws, for the flat ones (not the roof board). */
export function pictureFor(promo: Promo, slot: PromoSlot): PromoImage | null {
  switch (slot) {
    case "billboard":
      return promo.billboard ?? null;
    case "shop_board":
      return promo.shopBoard ?? null;
    case "board_room_banner":
      return promo.banner ?? null;
    case "lesson_card":
      return promo.logo ?? null;
    case "roof_board":
      return null;
  }
}

/**
 * Every (ad, place) a scene could show, each weighted so an ad's chances
 * add up to its own `weight` however many of the places it has: an ad in
 * two places is not twice as likely as one in a single place.
 */
export function sceneAdChoices(
  list: readonly Promo[],
  places: readonly PromoSlot[],
): (SceneAd & { weight: number })[] {
  return list.flatMap((promo) => {
    if (promo.kind !== "ad") return [];
    const slots = places.filter(
      (slot) => promo.placements.includes(slot) && hasPicture(promo, slot),
    );
    return slots.map((slot) => ({
      promo,
      slot,
      weight: promo.weight / slots.length,
    }));
  });
}

/**
 * The one ad a scene shows, and where: none for a learner not shown
 * promotions (`seesPromotions`), with `?promos=off` (`off`), or when no
 * ad is placed in any of the scene's places. `roll` is 0 up to 1, the same
 * for everything in the scene.
 */
export function pickSceneAd(
  list: readonly Promo[],
  {
    places,
    sees,
    off,
    roll,
  }: {
    places: readonly PromoSlot[];
    sees: boolean;
    off: boolean;
    roll: number;
  },
): SceneAd | null {
  if (!sees || off || !places.length) return null;
  const choice = pickByWeight(sceneAdChoices(list, places), roll);
  return choice ? { promo: choice.promo, slot: choice.slot } : null;
}

/**
 * `promoShown` once per view: `key` names the view (a scene visit, a
 * task), and a second call with the same key, place and promotion says
 * nothing.
 */
const counted = new Set<string>();
export function firstShowing(
  key: string,
  promo: Promo,
  slot: PromoSlot,
): boolean {
  const id = `${key}:${promo.slug}:${slot}`;
  if (counted.has(id)) return false;
  counted.add(id);
  return true;
}

/**
 * `?promos=off` in the address: no ads (the stills' photographers, as
 * `promosOff` in the lesson scenes' `livery.tsx`).
 */
export function promosOffInAddress(): boolean {
  try {
    return new URLSearchParams(window.location.search).get("promos") === "off";
  } catch {
    return false;
  }
}

/**
 * One roll and one name per task (or scene) a learner sees, kept for as
 * long as the task's object lives: a task keeps its ad while it is on.
 */
const visits = new WeakMap<object, { roll: number; id: string }>();
let visitCount = 0;
export function visitOf(task: object): { roll: number; id: string } {
  let v = visits.get(task);
  if (!v) {
    visitCount += 1;
    v = { roll: Math.random(), id: `visit-${visitCount}` };
    visits.set(task, v);
  }
  return v;
}
