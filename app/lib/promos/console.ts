/**
 * The console's words and rules for promotions, shared by its pages and
 * components: what each place and picture is called, which picture a place
 * draws (as `private.promo_slot_media`), a promotion's status, and the
 * pictures a kind carries.
 */
import type { PromoRow } from "~/database/promos/queries";
import type { PromoMediaKind, PromoSlot } from "~/schemas/promos";

import { isShownNow } from "./dates";

export const SLOT_LABEL: Record<PromoSlot, string> = {
  billboard: "Billboard",
  shop_board: "Shop board",
  roof_board: "Roof board",
  board_room_banner: "Classroom banner",
  lesson_card: "Lesson card",
};

/** Which picture each place draws (`private.promo_slot_media`). */
export const SLOT_MEDIA: Record<PromoSlot, PromoMediaKind> = {
  billboard: "billboard",
  shop_board: "shop_board",
  roof_board: "top_board",
  board_room_banner: "banner",
  lesson_card: "logo",
};

export const MEDIA_LABEL: Record<
  PromoMediaKind,
  { label: string; hint: string }
> = {
  wrap: {
    label: "Car wrap",
    hint: "The saloon's wrap, square (the art pipeline's saloon-wrap4-hi.webp). Stored at 2048 and 1024.",
  },
  top_board: {
    label: "Roof board",
    hint: "The board on the car's roof, about 3 to 1. Stored 1024 wide.",
  },
  billboard: {
    label: "Billboard",
    hint: "1536 x 512, cropped to fill. The billboard place.",
  },
  shop_board: {
    label: "Shop board",
    hint: "1024 x 384, cropped to fill. The shop board place.",
  },
  logo: {
    label: "Logo",
    hint: "Transparent, stored 512 wide. The lesson card place.",
  },
  banner: {
    label: "Banner",
    hint: "2048 x 384, cropped to fill. The classroom banner place.",
  },
};

export type PromoStatus = "live" | "scheduled" | "ended" | "off" | "archived";

export function promoStatus(promo: PromoRow, now = Date.now()): PromoStatus {
  if (promo.archived_at) return "archived";
  if (!promo.active) return "off";
  if (isShownNow(promo, now)) return "live";
  return Date.parse(promo.starts_at) > now ? "scheduled" : "ended";
}

/** The pictures a promotion of this kind carries. */
export function mediaKindsFor(kind: "livery" | "ad", useSchoolLivery: boolean) {
  if (kind === "livery") {
    return useSchoolLivery ? [] : (["wrap", "top_board"] as PromoMediaKind[]);
  }
  return ["billboard", "shop_board", "banner", "logo"] as PromoMediaKind[];
}
