/**
 * Promotions as the app draws them (owner, 2026-12-03): up to 5 exclusive
 * car liveries worn by learners with no running school pass, and ads in
 * places on the board and in lessons, all run by DriveRush staff from the
 * console (`/console/promos`). Data, not code: `active_promos()` hands the
 * ones shown now to everyone, the server keeps that for a few minutes
 * (`catalog.server.ts`), the root loader primes the store (`store.ts`).
 *
 * Every picture is a full URL here (`toPromo`), from the promo-media
 * bucket, or school-media for a school's promotion wearing its own live
 * livery. Files are named by content and cached for a year.
 */
import type { BoardCarId } from "@workspace/board-core/cars";

import type { CarPaint, TopBoard } from "~/lib/board/school-catalog";
import {
  type ActivePromo,
  PROMO_WRAP_CARS,
  type PromoKind,
  type PromoSlot,
} from "~/schemas/promos";

export type { PromoKind, PromoSlot };

/**
 * How many exclusive liveries may be live at the same moment. The database
 * holds the rule (`private.promo_livery_cap()`, the `livery_cap` refusal);
 * this copy is for the console's "3 of 5" (pgTAP checks they agree).
 */
export const LIVERY_CAP = 5;

/** A picture and its size in pixels. */
export type PromoImage = { src: string; width: number; height: number };

export type Promo = {
  id: string;
  /** Stable, for analytics and `?promo=` style overrides. */
  slug: string;
  kind: PromoKind;
  /** The name to show ("Savanna Tyres"). */
  title: string;
  /** Brand colours: `paint` for big areas, `ink` for text on white. */
  colors: { paint: string; ink: string };
  /** 1 to 10: how often it comes up against the others. */
  weight: number;
  /** An exclusive livery's saloon wrap, at two sizes (`lo` for phones that struggle). */
  wrap?: CarPaint;
  /**
   * Every vehicle it wraps, the saloon included (a company's livery may
   * wrap several; owner, 2026-12-04). Empty for an ad.
   */
  cars: Partial<Record<BoardCarId, CarPaint>>;
  /** The board on the car's roof (`top-board.ts`); none for a car without one. */
  topBoard?: TopBoard;
  /** 1536 x 512. */
  billboard?: PromoImage;
  shopBoard?: PromoImage;
  logo?: PromoImage;
  /** The classroom's banner. */
  banner?: PromoImage;
  /** Where an ad shows; each listed slot has its picture. */
  placements: PromoSlot[];
  /** For a driving school's promotion: which school. */
  school?: { slug: string; name: string };
};

/** The public URL of a bucket-qualified path (`promo-media/<path>`, `school-media/<path>`). */
export function publicMediaUrl(base: string, qualified: string): string {
  return `${base.replace(/\/$/, "")}/storage/v1/object/public/${qualified}`;
}

/** An `active_promos()` row as the app uses it, every path made a URL. */
export function toPromo(row: ActivePromo, base: string): Promo {
  const url = (path: string) => publicMediaUrl(base, path);
  const image = (ref?: { path: string; width: number; height: number }) =>
    ref
      ? { src: url(ref.path), width: ref.width, height: ref.height }
      : undefined;
  const m = row.media;
  const paint = (w?: { hi: string; lo: string }) =>
    w ? { hi: url(w.hi), lo: url(w.lo) } : undefined;
  const cars: Partial<Record<BoardCarId, CarPaint>> = {};
  if (m.wrap) cars.saloon = paint(m.wrap);
  for (const car of PROMO_WRAP_CARS) {
    const art = paint(m[`wrap_${car}`]);
    if (art) cars[car] = art;
  }
  return {
    id: row.id,
    slug: row.slug,
    kind: row.kind,
    title: row.title,
    colors: { paint: row.colours.paint, ink: row.colours.ink },
    weight: row.weight,
    wrap: paint(m.wrap),
    cars,
    topBoard: m.top_board
      ? {
          src: url(m.top_board.path),
          width: m.top_board.metres.width,
          height: m.top_board.metres.height,
          cut: m.top_board.cut,
          edge: m.top_board.edge,
        }
      : undefined,
    billboard: image(m.billboard),
    shopBoard: image(m.shop_board),
    logo: image(m.logo),
    banner: image(m.banner),
    placements: row.placements,
    school: row.school ?? undefined,
  };
}

/** The exclusive liveries live now, heaviest first. */
export function exclusiveLiveries(list: readonly Promo[]): Promo[] {
  return list.filter((p) => p.kind === "livery" && p.wrap);
}

/** The ads that show in one place, heaviest first. */
export function adsFor(list: readonly Promo[], slot: PromoSlot): Promo[] {
  return list.filter((p) => p.kind === "ad" && p.placements.includes(slot));
}

/**
 * One promotion from a list, drawn by weight (`roll` from 0 up to, not
 * including, 1), or none from an empty list.
 */
export function pickByWeight<T extends { weight: number }>(
  list: readonly T[],
  roll: number,
): T | null {
  const total = list.reduce((sum, p) => sum + p.weight, 0);
  if (total <= 0) return null;
  let at = Math.min(Math.max(roll, 0), 0.999999) * total;
  for (const promo of list) {
    at -= promo.weight;
    if (at < 0) return promo;
  }
  return list[list.length - 1] ?? null;
}
