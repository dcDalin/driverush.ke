/**
 * The console's words and rules for promotions, shared by its pages and
 * components: what each place and picture is called, which picture a place
 * draws (as `private.promo_slot_media`), a promotion's status, and the
 * pictures a kind carries.
 */
import type { PromoRow } from "~/database/promos/queries";
import {
  PROMO_WRAP_CARS,
  type PromoMediaKind,
  type PromoSlot,
  type PromoWrapCar,
} from "~/schemas/promos";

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

const WRAP_CAR_LABEL: Record<PromoWrapCar, string> = {
  hatchback: "Hatchback",
  wagon: "Wagon",
  crossover: "Crossover",
  suv: "SUV",
  pickup: "Pickup",
  van: "Van",
  lorry: "Lorry",
};

export const MEDIA_LABEL: Record<
  PromoMediaKind,
  { label: string; hint: string }
> = {
  wrap: {
    label: "Car wrap: saloon",
    hint: "The saloon's wrap, square (the art pipeline's saloon-wrap4-hi.webp). Stored at 2048 and 1024. A livery needs this one.",
  },
  ...(Object.fromEntries(
    PROMO_WRAP_CARS.map((car) => [
      `wrap_${car}`,
      {
        label: `Car wrap: ${WRAP_CAR_LABEL[car].toLowerCase().replace("suv", "SUV")}`,
        hint: `Optional, square (${car}-wrap4-hi.webp). A learner who has not picked a car gets one of the wrapped ones.`,
      },
    ]),
  ) as Record<`wrap_${PromoWrapCar}`, { label: string; hint: string }>),
  top_board: {
    label: "Roof board",
    hint: "Optional: not every car has one. The board on the car's roof, about 3 to 1. Stored 1024 wide.",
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
    // A company's livery may wrap several vehicles and have no roof board
    // (owner, 2026-12-04: Faras); its logo shows where a sponsor's does.
    return useSchoolLivery
      ? []
      : ([
          "wrap",
          ...PROMO_WRAP_CARS.map((car) => `wrap_${car}` as const),
          "top_board",
          "logo",
        ] satisfies PromoMediaKind[]);
  }
  return ["billboard", "shop_board", "banner", "logo"] as PromoMediaKind[];
}
