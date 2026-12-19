/**
 * A driving school as the 3D board dresses it: its paint, roof board, logo
 * and classroom, from a `board_schools()` row (`school-schema.ts`). Both
 * apps read the same rows; the main site's store of them is
 * `apps/web/app/lib/board/school-catalog.ts`.
 */
import type { BoardCarId } from "@workspace/board-core/cars";

import type { BoardSchool } from "./school-schema";

/** A school's paint for one car, at two sizes (phones that struggle get `lo`). */
export type CarPaint = { hi: string; lo: string };

/**
 * The name board on the roof of a school's car (`top-board.ts`): its picture,
 * its size in metres, how much of each corner is cut off, and its edge colour.
 */
export type TopBoard = {
  src: string;
  width: number;
  height: number;
  cut: number;
  edge: string;
};

export type Sponsor = {
  /** The school's slug: staff's `?sponsor=`, PostHog's `school`. */
  id: string;
  /** The school's full name, as it should be written. */
  school: string;
  /** Its brand colours: `paint` for big areas, `ink` for text on white. */
  colors: { paint: string; ink: string };
  /** Logos with transparent backgrounds. `mono` is white, for brass and board paint. */
  logo: { full: string; mono: string };
  /** The school's paint per board car; `base` is the body colour while it loads. */
  livery?: { base: string; cars: Partial<Record<BoardCarId, CarPaint>> };
  /** The name board on the learner's car's roof. */
  topBoard?: TopBoard;
  /** The classroom's banner, posters and stripe rail (`~/lib/board/room`). */
  room?: {
    banner: { hi: string; lo: string };
    posters: { logo: string; lessons: string };
    rail: { gold: string; red: string };
  };
  /** Car menu pictures in the school's paint. */
  thumbs: Partial<Record<BoardCarId, string>>;
  /** The school's site, for "Book lessons". */
  url?: string;
  /** Sponsoring now with a live livery: named in the row of the board's schools. */
  live: boolean;
  /** The livery's id (for counting and previews). */
  liveryId?: string;
  /** Worn as an exclusive livery: the promotion's id (for counting). */
  promoId?: string;
};

/** The public URL of a school-media path (`<supabase>/storage/v1/object/public/school-media/<path>`). */
export function mediaUrl(base: string, path: string): string {
  return `${base.replace(/\/$/, "")}/storage/v1/object/public/school-media/${path}`;
}

const FALLBACK_COLORS = { paint: "#1f2937", ink: "#111827" };

/**
 * A `board_schools()` row as the board uses it, with every path made a URL.
 * A school without a live livery still has its name, colours and logo (its
 * learners see plain cars).
 */
export function toSponsor(row: BoardSchool, base: string): Sponsor {
  const url = (path: string) => mediaUrl(base, path);
  const livery = row.livery;
  const profile = row.profile;
  const fullLogo = profile?.logo?.path ?? livery?.marks.full;
  const monoLogo = livery?.marks.mono ?? profile?.logo_mono?.path ?? fullLogo;
  const cars = livery
    ? (Object.fromEntries(
        Object.entries(livery.paint).map(([car, p]) => [
          car,
          { hi: url(p.hi), lo: url(p.lo) },
        ]),
      ) as Partial<Record<BoardCarId, CarPaint>>)
    : undefined;
  return {
    id: row.slug,
    school: row.name,
    colors: {
      paint:
        profile?.brand_paint ?? livery?.base_color ?? FALLBACK_COLORS.paint,
      ink: profile?.brand_ink ?? FALLBACK_COLORS.ink,
    },
    logo: {
      full: fullLogo ? url(fullLogo) : "",
      mono: monoLogo ? url(monoLogo) : "",
    },
    livery: livery && cars ? { base: livery.base_color, cars } : undefined,
    topBoard: livery?.top_board
      ? {
          src: url(livery.top_board.path),
          width: livery.top_board.metres.width,
          height: livery.top_board.metres.height,
          cut: livery.top_board.cut,
          edge: livery.top_board.edge,
        }
      : undefined,
    room:
      livery?.banner && livery.posters
        ? {
            banner: { hi: url(livery.banner.hi), lo: url(livery.banner.lo) },
            posters: {
              logo: url(livery.posters.logo),
              lessons: url(livery.posters.lessons),
            },
            rail: livery.rail,
          }
        : undefined,
    thumbs: livery
      ? (Object.fromEntries(
          Object.entries(livery.thumbs).map(([car, p]) => [car, url(p)]),
        ) as Partial<Record<BoardCarId, string>>)
      : {},
    url: profile?.website_url ?? undefined,
    live: row.sponsoring && livery !== null,
    liveryId: livery?.id,
  };
}
