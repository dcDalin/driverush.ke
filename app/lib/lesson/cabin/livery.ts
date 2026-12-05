/**
 * What the cabin car wears (chapter 5): a school's saloon livery, or an
 * exclusive promotion's when the visit's promotion is one
 * (`CabinLivery` in components/lesson/cabin/car-livery.tsx puts it on).
 */
import type { BoardTier } from "~/lib/board/quality";
import type {
  Sponsor,
  TopBoard as TopBoardSpec,
} from "~/lib/board/school-catalog";
import type { Promo } from "~/lib/promos/types";

/** What the car wears: its body colour, its wrap and its roof board. */
export type CabinLook = {
  base: string;
  wrap: string | null;
  board: TopBoardSpec | null;
};

/**
 * The look for a school, or an exclusive livery's when the visit's
 * promotion is one; none for neither (the car's own paint).
 */
export function cabinLook({
  school,
  ad,
  tier,
}: {
  school: Sponsor | null;
  ad: Promo | null;
  tier: BoardTier;
}): CabinLook | null {
  const small = tier === "low";
  const promoPaint =
    ad?.kind === "livery" ? (ad.cars.saloon ?? ad.wrap ?? null) : null;
  if (ad && promoPaint) {
    return {
      base: ad.colors.paint,
      wrap: small ? promoPaint.lo : promoPaint.hi,
      board: ad.topBoard ?? null,
    };
  }
  if (!school) return null;
  const paint = school.livery?.cars.saloon ?? null;
  return {
    base: school.livery?.base ?? school.colors.paint,
    wrap: paint ? (small ? paint.lo : paint.hi) : null,
    board: school.topBoard ?? null,
  };
}
