/**
 * Open Graph cards — the picture that shows up when a DriveRush link lands in
 * WhatsApp, X or Facebook.
 *
 * These are real image files in `public/og/`, not runtime-generated images. They're
 * captured from `/tools/og`, a route that renders each card with the app's own
 * fonts, colours and artwork (actual sprite crops off the Pelican chart,
 * actual GLB models in the 3D card), then screenshotted by
 * `scripts/build-og-images.mjs`. So the previews look like the product without
 * any image service to run, pay for, or wake up on a cold start.
 *
 * The cost of that choice: a card can't carry a per-share number ("9/10"). The
 * headline text does that, and it's the part a reader scans first anyway.
 *
 * Regenerate after editing a card:
 *   npm run dev            # in one terminal
 *   npm run build:og       # in another
 */

import {
  boardCardPath,
  type LoadedSchools,
  posterSchool,
} from "./board/poster";

/** Facebook/X/WhatsApp all render 1.91:1 well; 1200×630 is the safe size. */
export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

export type OgCardId =
  "default" | "board" | "pelican" | "signs3d" | "road-signs";

export type OgCard = {
  id: OgCardId;
  /** What the card is for — shown in the authoring route's list. */
  blurb: string;
  /** Alt text, mirrored into `og:image:alt`. */
  alt: string;
};

export const OG_CARDS: OgCard[] = [
  {
    id: "default",
    blurb: "Site-wide fallback for any page without its own card.",
    alt: "DriveRush: practise the Model Town Board and memorise Kenyan road signs",
  },
  {
    id: "board",
    blurb: "The home page and the Model Town Board pages.",
    alt: "The Model Town Board game: a driving school's car going round the roundabout, with a pale yellow cross marking each road",
  },
  {
    id: "pelican",
    blurb: "Shared Pelican chart runs.",
    alt: "Kenyan road signs from the Pelican chart, shown close up",
  },
  {
    id: "signs3d",
    blurb: "Shared 3D recognition runs.",
    alt: "Kenyan road signs modelled in 3D on their posts",
  },
  {
    id: "road-signs",
    blurb: "The road-sign chart page and anything sign-reference shaped.",
    alt: "A grid of Kenyan road signs from the Pelican chart",
  },
];

/**
 * Cards that ship as JPEG. The board card is a photo-like 3D still, which
 * comes to about 300 kB as a PNG: right at the size where WhatsApp has been
 * known to drop the preview picture. As a JPEG it is well under half that.
 * The flat cards stay PNG, where they are small and sharper.
 * Keep in step with `jpeg` in `scripts/build-og-images.mjs`.
 */
const JPEG_CARDS: ReadonlySet<OgCardId> = new Set(["board"]);

/**
 * Site-relative path to a card's image. The board's card shows the cars in a
 * driving school's paint: today's school, one card per school
 * (`lib/board/poster.ts`).
 */
export function ogCardPath(id: OgCardId, loaded?: LoadedSchools): string {
  // In a page's head: from the root's data (`rootSchools`), so the server
  // and the browser agree on the school.
  if (id === "board") {
    return boardCardPath(
      loaded ? posterSchool(loaded.at, loaded.schools) : posterSchool(),
    );
  }
  return `/og/${id}.${JPEG_CARDS.has(id) ? "jpg" : "png"}`;
}

/** Alt text for a card, for `og:image:alt`. */
export function ogCardAlt(id: OgCardId): string {
  return OG_CARDS.find((c) => c.id === id)?.alt ?? SITE_CARD_ALT;
}

const SITE_CARD_ALT =
  "DriveRush: practise the Model Town Board and memorise Kenyan road signs";
