/**
 * The two road-sign trainers, the whole product: the Pelican chart (one sign at
 * a time zoomed out of the chart) and 3D signs (spinnable GLB models).
 */
import type { IconDef } from "@workspace/ui/components/icons/icons";
import { PelicanIcon, Sign3DIcon } from "@workspace/ui/components/icons/icons";

import pelican from "~/data/road-signs-pelican.json";

/** How many signs the trainers cover. Copy states this number, never "every". */
export const SIGN_COUNT = pelican.regions.length;

/**
 * How many of them spin in 3D: the warning and regulatory signs (the
 * information signs have no models). Kept here as a number so a page can say
 * it without loading the 3D list; `sign-copy.test.ts` holds it to the list.
 */
export const SIGN_3D_COUNT = 82;

/** Every sign on the chart, by the id progress is saved under. */
export const SIGN_IDS: readonly string[] = pelican.regions.map((r) => r.id);

export type SignGame = {
  /** URL slug: the route is `/road-signs/${slug}`. */
  slug: "pelican" | "3d";
  title: string;
  /** One or two sentences, short enough for a phone-width card. */
  blurb: string;
  icon: IconDef;
  to: string;
};

export const SIGN_GAMES: SignGame[] = [
  {
    slug: "pelican",
    title: "Pelican chart",
    blurb: "We zoom into one sign at a time. Name it before the answer shows.",
    icon: PelicanIcon,
    to: "/road-signs/pelican",
  },
  {
    slug: "3d",
    title: "3D signs",
    blurb: "Spin each sign and read it from any angle, like on the road.",
    icon: Sign3DIcon,
    to: "/road-signs/3d",
  },
];
