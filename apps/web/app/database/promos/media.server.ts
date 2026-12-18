/**
 * A promotion's picture, uploaded from the console, on the server. The
 * staff gate runs first in the route action; this makes the sizes the app
 * draws (WebP; nothing is transformed on request, Supabase bills that), names
 * each file by its content (`<promo_id>/<kind>/<sha256, 16 hex>.webp`,
 * cached a year), uploads it with the staff member's own session (row level
 * security lets staff write promo-media, nobody else), writes it into the
 * promotion's `media`, and removes the file it replaced.
 *
 *   wrap        square: 2048 (hi) and 1024 (lo), the saloon's UV wrap
 *   wrap_<car>  the same for another vehicle (hatchback, suv, pickup, ...)
 *   top_board   1024 wide, with its size in metres, corner cut and edge
 *   billboard   1536 x 512 (cropped to fill)
 *   shop_board  1024 x 384 (cropped to fill)
 *   logo        512 wide, edges kept (near-lossless)
 *   banner      2048 x 384 (cropped to fill)
 */
import { createHash } from "node:crypto";

import {
  isWrapKind,
  type PromoMediaKind,
  type PromoWrapKind,
} from "~/schemas/promos";

import { fail, ok, type Result } from "../result";
import { logoFormat } from "../schools/logo.server";
import type { Json, TypedSupabaseClient } from "../types";
import { setPromoMedia } from "./mutations";

export const PROMO_MEDIA = "promo-media";
const YEAR = "31536000";
/** A phone photo fits; a picture made to exhaust memory does not. */
const MAX_PIXELS = 40_000_000;

type Size = { width: number; height?: number; fit?: "cover" | "inside" };

/** The sizes each kind is stored at (the budget the scenes are built for). */
export const PROMO_MEDIA_SIZES: Record<
  Exclude<PromoMediaKind, PromoWrapKind>,
  Size
> & { wrap: { hi: Size; lo: Size } } = {
  wrap: {
    hi: { width: 2048, height: 2048 },
    lo: { width: 1024, height: 1024 },
  },
  top_board: { width: 1024, fit: "inside" },
  billboard: { width: 1536, height: 512, fit: "cover" },
  shop_board: { width: 1024, height: 384, fit: "cover" },
  logo: { width: 512, fit: "inside" },
  banner: { width: 2048, height: 384, fit: "cover" },
};

type Made = { bytes: Buffer; width: number; height: number };

async function make(
  input: Buffer,
  size: Size,
  lossless = false,
): Promise<Made> {
  const { default: sharp } = await import("sharp");
  const out = await sharp(input, { limitInputPixels: MAX_PIXELS })
    .rotate()
    .resize({
      width: size.width,
      height: size.height,
      fit: size.fit ?? "fill",
      withoutEnlargement: size.fit === "inside",
    })
    .webp(
      lossless
        ? { nearLossless: true, quality: 60, effort: 5 }
        : { quality: 86, effort: 5 },
    )
    .toBuffer({ resolveWithObject: true });
  return { bytes: out.data, width: out.info.width, height: out.info.height };
}

async function store(
  supabase: TypedSupabaseClient,
  promoId: string,
  kind: PromoMediaKind,
  made: Made,
): Promise<string | null> {
  const hash = createHash("sha256")
    .update(made.bytes)
    .digest("hex")
    .slice(0, 16);
  const path = `${promoId}/${kind}/${hash}.webp`;
  const { error } = await supabase.storage
    .from(PROMO_MEDIA)
    .upload(path, made.bytes, {
      contentType: "image/webp",
      cacheControl: YEAR,
      upsert: false,
    });
  if (error && !/exists|duplicate/i.test(error.message)) return null;
  return path;
}

/** Every promo-media path inside one media value. */
function pathsIn(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([key, v]) =>
      key === "path" || key === "hi" || key === "lo"
        ? typeof v === "string"
          ? [v]
          : []
        : [],
    );
  }
  return [];
}

export async function uploadPromoMedia({
  supabase,
  promoId,
  kind,
  file,
  board,
  previous,
}: {
  supabase: TypedSupabaseClient;
  promoId: string;
  kind: PromoMediaKind;
  file: File;
  /** The roof board's size and look (`top_board` only). */
  board?: { width: number; height: number; cut: number; edge: string };
  /** The promotion's media before, to remove what this replaces. */
  previous: Record<string, unknown>;
}): Promise<Result<null>> {
  const input = Buffer.from(await file.arrayBuffer());
  // The file's own bytes decide, never the type the browser declared.
  if (!logoFormat(input)) return fail("A PNG, JPEG or WebP picture.");

  let value: Json;
  try {
    if (isWrapKind(kind)) {
      const { default: sharp } = await import("sharp");
      const meta = await sharp(input, {
        limitInputPixels: MAX_PIXELS,
      }).metadata();
      if (!meta.width || meta.width !== meta.height) {
        return fail(
          "A car wrap is square, like the art pipeline's <car>-wrap4-hi.webp.",
        );
      }
      const [hi, lo] = await Promise.all([
        make(input, PROMO_MEDIA_SIZES.wrap.hi),
        make(input, PROMO_MEDIA_SIZES.wrap.lo),
      ]);
      const [hiPath, loPath] = await Promise.all([
        store(supabase, promoId, kind, hi),
        store(supabase, promoId, kind, lo),
      ]);
      if (!hiPath || !loPath) {
        return fail("The upload did not go through. Try again.");
      }
      value = { hi: hiPath, lo: loPath };
    } else {
      const made = await make(input, PROMO_MEDIA_SIZES[kind], kind === "logo");
      const path = await store(supabase, promoId, kind, made);
      if (!path) return fail("The upload did not go through. Try again.");
      value = { path, width: made.width, height: made.height };
      if (kind === "top_board") {
        const b = board ?? {
          width: 1.35,
          height: 0.45,
          cut: 0.04,
          edge: "#e3271b",
        };
        value = {
          ...value,
          metres: { width: b.width, height: b.height },
          cut: b.cut,
          edge: b.edge,
        };
      }
    }
  } catch (error) {
    if (error instanceof Error && /pixel limit/i.test(error.message)) {
      return fail("That picture is too big. Use one under 40 megapixels.");
    }
    return fail("That file is not a picture we can read.");
  }

  const saved = await setPromoMedia(supabase, promoId, kind, value);
  if (saved.error) return saved;

  // The files it replaced: nothing points at them any more. Best effort.
  const kept = new Set(pathsIn(value));
  const old = pathsIn(previous[kind]).filter((p) => !kept.has(p));
  if (old.length > 0) await supabase.storage.from(PROMO_MEDIA).remove(old);
  return ok(null);
}

/** Takes a picture off a promotion and removes its files. */
export async function removePromoMedia({
  supabase,
  promoId,
  kind,
  previous,
}: {
  supabase: TypedSupabaseClient;
  promoId: string;
  kind: PromoMediaKind;
  previous: Record<string, unknown>;
}): Promise<Result<null>> {
  const saved = await setPromoMedia(supabase, promoId, kind, null);
  if (saved.error) return saved;
  const old = pathsIn(previous[kind]);
  if (old.length > 0) await supabase.storage.from(PROMO_MEDIA).remove(old);
  return ok(null);
}
