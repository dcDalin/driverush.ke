/**
 * Open Graph cards: the picture that shows up when a DriveRush link lands in
 * WhatsApp, X, Facebook, LinkedIn or Telegram.
 *
 * These are real image files in `public/og/`, committed with the code, so
 * development, staging and production show the same cards (owner,
 * 2026-12-05: none changes with the day or the school). They're captured
 * from `/tools/og`, a route that renders each card with the app's own
 * fonts, colours and artwork (sign crops off the Pelican chart, the real
 * GLB models, the board's own 3D still), then photographed at twice the
 * size and shrunk by `scripts/build-og-images.mjs`, so the text is sharp.
 *
 * Each card keeps its words and main picture inside the middle square, so
 * it reads whole in a wide preview and in WhatsApp's or iMessage's square
 * one. The cost of static cards: a card can't carry a per-share number
 * ("9/10"). The headline does that, and it's what a reader scans first.
 *
 * Regenerate after editing a card:
 *   npm run dev            # in one terminal
 *   npm run build:og       # in another
 */

/** Facebook/X/WhatsApp all render 1.91:1 well; 1200×630 is the safe size. */
export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

/**
 * Bumped when the cards are redrawn: a new address is the only way to get
 * WhatsApp and Facebook, which keep a link's picture, to fetch the new one.
 */
const OG_VERSION = 2;

export type OgCardId =
  "default" | "board" | "pelican" | "signs3d" | "road-signs";

export type OgCard = {
  id: OgCardId;
  /** What the card is for: shown in the authoring route's list. */
  blurb: string;
  /** Alt text, mirrored into `og:image:alt`. */
  alt: string;
};

export const OG_CARDS: OgCard[] = [
  {
    id: "default",
    blurb: "Site-wide fallback for any page without its own card.",
    alt: "DriveRush: pass your driving test, with the Model Town Board, Kenyan road signs and driving theory",
  },
  {
    id: "board",
    blurb: "The home page and the Model Town Board pages.",
    alt: "The Model Town Board game: a car on the roundabout, the green island behind it",
  },
  {
    id: "pelican",
    blurb: "Shared Pelican chart runs.",
    alt: "Kenyan road signs from the Pelican chart: STOP, no entry and turn left",
  },
  {
    id: "signs3d",
    blurb: "Shared 3D recognition runs.",
    alt: "Kenyan road signs modelled in 3D on their posts",
  },
  {
    id: "road-signs",
    blurb: "The road-sign chart page and anything sign-reference shaped.",
    alt: "A wall of Kenyan road signs from the Pelican chart",
  },
];

/** A rectangle in a card's own 1200×630 pixels. */
export type OgTile = { x: number; y: number; w: number; h: number };

/**
 * Where the sign tiles sit on the trainers' cards. `/tools/og` lays them
 * out here, and the share picture (`share-picture.ts`) cuts the same
 * rectangles out of the shipped card, so the two never drift apart.
 */
export const OG_TILES = {
  pelican: [295, 505, 715].map((x) => ({ x, y: 300, w: 190, h: 190 })),
  signs3d: [286, 502, 718].map((x) => ({ x, y: 262, w: 196, h: 322 })),
} satisfies Record<string, OgTile[]>;

/** Site-relative path to a card's image. */
export function ogCardPath(id: OgCardId): string {
  return `/og/${id}.jpg?v=${OG_VERSION}`;
}

/** Alt text for a card, for `og:image:alt`. */
export function ogCardAlt(id: OgCardId): string {
  return OG_CARDS.find((c) => c.id === id)?.alt ?? OG_CARDS[0]!.alt;
}
