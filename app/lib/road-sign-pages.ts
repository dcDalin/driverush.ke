/**
 * One indexable page per sign, at `/road-signs/:slug`. Everything comes from the
 * chart's data, so a sign added to `road-signs-pelican.json` gets a page and a
 * sitemap entry by itself, as long as it has a line in `SIGN_DETAILS`.
 */
import { SIGN_DETAILS } from "~/data/road-sign-details";
import signs3d from "~/data/road-signs-3d.json";
import pelican from "~/data/road-signs-pelican.json";
import type { FocusRegion, RegionBox, SignCategoryId } from "~/lib/image-focus";
import { signCrop } from "~/lib/sign-crops";
import { RENAMED_SIGN_SLUGS, signSlugs } from "~/lib/sign-slug";

import { TITLE_SUFFIX } from "./site";

export type SignPage = FocusRegion & {
  slug: string;
  detail: string;
  /**
   * The sign's artwork alone, without its code key. The region itself covers the
   * whole sign card, key included, for the trainer's camera. See `signCrop`.
   */
  crop: RegionBox;
};

export const CHART_SRC = pelican.imageSrc as string;

/**
 * Each sign in search also has a picture file of its own, so it can be found
 * in image search. `scripts/build-sign-images.mjs` writes them, this size
 * square, from the same crop the page draws.
 */
export const SIGN_IMAGE_SIZE = 512;
export const signImagePath = (sign: { slug: string }) =>
  `/assets/road-signs/signs/${sign.slug}.png`;

const REGIONS = pelican.regions as FocusRegion[];
const SLUGS = signSlugs(REGIONS);

export const SIGN_PAGES: SignPage[] = REGIONS.map((region, i) => ({
  ...region,
  slug: SLUGS[i]!,
  detail: SIGN_DETAILS[region.code ?? ""] ?? "",
  crop: signCrop(region),
}));

const BY_SLUG = new Map(SIGN_PAGES.map((sign) => [sign.slug, sign]));
const BY_CODE = new Map(SIGN_PAGES.map((sign) => [sign.code, sign]));
const CODES_IN_3D = new Set(signs3d.signs.map((sign) => sign.code));
const MODEL_BY_CODE = new Map(
  signs3d.signs.map((sign) => [sign.code, sign.modelSrc]),
);

/**
 * A sign by its address. A renamed sign's old address still finds it: a
 * lesson names its signs by address, and changing a lesson's text would
 * change its block's revision in the course catalog.
 */
export function signPageBySlug(slug: string | undefined): SignPage | undefined {
  return slug ? BY_SLUG.get(RENAMED_SIGN_SLUGS[slug] ?? slug) : undefined;
}

/**
 * Signs whose name and meaning were confirmed against an official source, on
 * 2026-11-05: the Ministry of Roads road signs manual (Design Manual for Roads and
 * Bridges, Part 5a). No copy of the NTSA Highway Code itself could be obtained.
 * The rest still have pages for anyone browsing, but stay out of search until
 * someone checks them against the Highway Code: add the code here when they do.
 *
 * Added 2026-11-10, matched by artwork against the same manual's figures, since
 * it doesn't use the chart's codes: M.7 (cycle track, fig. 5.28), M.10 and M.11
 * (minimum speed, fig. 5.21), P.2 (no vehicles, fig. 5.33), P.33 (no stopping,
 * fig. 5.25). Still open: P.39's artwork (one bar, ZONE) is a no-parking sign but
 * it's named "No stopping zone", and P.3 shows a car but is named for all
 * vehicles. Both need new audio before their names can change.
 *
 * Added 2026-12-13 from chart 2, by artwork against the same manual: 1.4
 * (map type sign for a roundabout, fig. 2.15), 1.15 (route confirmatory
 * sign, three destinations, fig. 2.29), 1.28 (the parking P, fig. 4.11),
 * 1.31 (hospital, fig. 4.15; ours adds the word) and 1.34 (no through way,
 * fig. 4.9). Left out: W.34 (the manual's single cross means an unguarded
 * level crossing, and it has no multiple-track cross), S.3 (the manual's
 * chevron is black and yellow), 1.29 (the manual's says P 100m in a symbol,
 * ours "Parking 500 m" in words), the one way, bus stop, taxi, fuel and
 * in/out plates (not in the manual), and the other direction and route
 * signs that share one name (their pages would read alike).
 */
const CONFIRMED_CODES = new Set([
  "W.1",
  "W.2",
  "W.3",
  "W.4",
  "W.5",
  "W.6",
  "W.7",
  "W.8",
  "W.9",
  "W.10",
  "W.11",
  "W.12",
  "W.13(a)",
  "W.14",
  "W.16",
  "W.17",
  "W.18",
  "W.20",
  "W.21",
  "W.22",
  "W.23",
  "W.24",
  "W.25",
  "W.27",
  "W.30",
  "W.31",
  "W.32",
  "R.1",
  "R.2",
  "M.2",
  "M.3",
  "M.5",
  "M.7",
  "M.10",
  "M.11",
  "P.1",
  "P.2",
  "P.15",
  "P.16",
  "P.17",
  "P.20",
  "P.21",
  "P.22",
  "P.23",
  "P.25",
  "P.27b",
  "P.30",
  "P.32",
  "P.33",
  "1.4",
  "1.15",
  "1.28",
  "1.31",
  "1.34",
]);

export function isSignConfirmed(sign: { code?: string }): boolean {
  return !!sign.code && CONFIRMED_CODES.has(sign.code);
}

export function signPageByCode(code: string): SignPage | undefined {
  return BY_CODE.get(code);
}

export function signPagePath(sign: { slug: string }): string {
  return `/road-signs/${sign.slug}`;
}

export function hasSign3D(sign: { code?: string }): boolean {
  return !!sign.code && CODES_IN_3D.has(sign.code);
}

/** The sign's 3D model (the 3D trainer's GLB), when it has one. */
export function sign3DModelSrc(sign: { code?: string }): string | undefined {
  return sign.code ? MODEL_BY_CODE.get(sign.code) : undefined;
}

/** The next few signs in the same class, in chart order, wrapping at the end. */
export function relatedSigns(sign: SignPage, count = 6): SignPage[] {
  const sameClass = SIGN_PAGES.filter((s) => s.category === sign.category);
  const at = sameClass.findIndex((s) => s.slug === sign.slug);
  const following = Array.from(
    { length: sameClass.length - 1 },
    (_, i) => sameClass[(at + i + 1) % sameClass.length]!,
  );
  // Pages that are in search first, so links lead somewhere a search engine
  // will keep. The order within each group stays the chart's.
  return [
    ...following.filter((s) => isSignConfirmed(s)),
    ...following.filter((s) => !isSignConfirmed(s)),
  ].slice(0, count);
}

/** How to read a whole class of signs, and what to call one in a sentence. */
export const SIGN_CLASS_GUIDE: Record<
  SignCategoryId,
  { label: string; singular: string; rule: string }
> = {
  warning: {
    label: "Warning signs",
    singular: "warning sign",
    rule: "Warning signs are red-bordered triangles pointing up. They don't order you to do anything: they tell you what's coming so you can slow down and get ready.",
  },
  priority: {
    label: "Priority signs",
    singular: "priority sign",
    rule: "Priority signs tell you who goes first at a junction. Their shapes are unique, a red octagon for STOP and a triangle standing on its point for GIVE WAY, so you can recognise them at a glance.",
  },
  mandatory: {
    label: "Mandatory signs",
    singular: "mandatory sign",
    rule: "Mandatory signs are blue circles, and they tell you what you must do. If you see a blue disc, it's an order rather than a suggestion.",
  },
  prohibitory: {
    label: "Prohibitory signs",
    singular: "prohibitory sign",
    rule: "Prohibitory signs are mostly circles with a red ring, and they tell you what you must not do or set a limit you must keep. They're the opposite of the blue circles, which tell you what you must do.",
  },
  other: {
    label: "Other road signs",
    singular: "road sign",
    rule: "Read a sign's shape and colour first: a red triangle warns, a red ring forbids, a blue circle commands and a rectangle informs.",
  },
  "additional-panels": {
    label: "Additional panels",
    singular: "additional panel",
    rule: "Additional panels are small rectangles fixed under a main sign. They add detail such as a distance, a direction or a time, and they never apply on their own.",
  },
  informatory: {
    label: "Information signs",
    singular: "information sign",
    rule: "Information signs are rectangles that tell you where you are, where a road goes and what is nearby. Green ones show trunk roads, white ones other roads, and blue squares point out services such as parking, fuel or a hospital.",
  },
};

/** Room for the title before " · DriveRush" makes it too long for a result. */
const TITLE_ROOM = 60 - TITLE_SUFFIX.length;

/** "Stop sign", without saying "sign" twice for a name that has it already. */
export function signHeading(name: string): string {
  // "Direction sign for trunk road" has it already, mid-name.
  return /\bsign\b/i.test(name) ? name : `${name} sign`;
}

/**
 * The everyday name for signs whose chart name is too long for a search
 * result. The page itself keeps the chart name.
 */
const SHORT_NAMES: Record<string, string> = {
  "No entry for vehicles exceeding height shown": "Height limit",
  "No entry for vehicles exceeding weight shown": "Weight limit",
  "No entry for vehicles exceeding weight shown on one axle":
    "Axle weight limit",
  "Overtaking of four-wheeled vehicles prohibited": "No overtaking",
  "Advance direction sign for roundabout junction": "Roundabout direction sign",
};

/** The longest of these that fits in a search result. */
export function signTitle(name: string): string {
  const heading = signHeading(SHORT_NAMES[name] ?? name);
  return (
    [`${heading}: meaning in Kenya`, `${heading} in Kenya`, heading].find(
      (title) => title.length <= TITLE_ROOM,
    ) ?? heading
  );
}
