/**
 * The exclusive liveries (`kind: "livery"` promotions) as the board's
 * schools (`Sponsor`), so the board and the lesson scenes wear them the way
 * they wear a school's livery (owner, 2026-12-03): learners with no running
 * pass see these take turns. A driving school's promotion wears the
 * school's own full livery (its room, its posters, every car) when the
 * school has one live; any other promotion its saloon wrap and roof board.
 */
import { type Sponsor, sponsorById } from "~/lib/board/school-catalog";

import { exclusiveLiveries, type Promo } from "./types";

export function promoSponsor(
  promo: Promo,
  schools?: readonly Sponsor[],
): Sponsor | null {
  if (!promo.wrap) return null;
  const school = promo.school ? sponsorById(promo.school.slug, schools) : null;
  if (school?.livery) {
    return { ...school, live: true, promoId: promo.id };
  }
  return {
    id: promo.school?.slug ?? `promo-${promo.slug}`,
    school: promo.school?.name ?? promo.title,
    colors: promo.colors,
    logo: {
      full: promo.logo?.src ?? "",
      mono: promo.logo?.src ?? "",
    },
    livery: { base: promo.colors.paint, cars: { saloon: promo.wrap } },
    topBoard: promo.topBoard,
    thumbs: {},
    stills: {},
    live: true,
    promoId: promo.id,
  };
}

/** The exclusive liveries live now, as schools to take turns on the board. */
export function promoSponsors(
  list: readonly Promo[],
  schools?: readonly Sponsor[],
): Sponsor[] {
  return exclusiveLiveries(list)
    .map((p) => promoSponsor(p, schools))
    .filter((s): s is Sponsor => s !== null);
}
