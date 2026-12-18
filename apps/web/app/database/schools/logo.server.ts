/**
 * A school owner's logo upload, on the server. The owner gate runs first in
 * the route action; this makes the sizes the app shows (WebP, 1024 px wide
 * for the colour logo, 2048 for the white one on brass plates), names the
 * file by its content (`<school_id>/logo/<sha256, 16 hex>.webp`, cached for
 * a year), uploads it with the service role (no client may write the
 * bucket), records it with `school_set_logo`, and removes the file it
 * replaced. Nothing is transformed on request: Supabase's transforms are
 * billed per request.
 */
import { createHash } from "node:crypto";

import { fail, ok, reasonFor, type Result } from "../result";
import { getSupabaseServiceClient } from "../supabase/service.server";

export const SCHOOL_MEDIA = "school-media";
const YEAR = "31536000";
const WIDTH = { logo: 1024, logo_mono: 2048 } as const;
/** A phone photo of a sign fits; a picture made to exhaust memory does not. */
const LOGO_MAX_PIXELS = 40_000_000;

/** PNG, JPEG or WebP by the file's first bytes, else null. */
export function logoFormat(bytes: Uint8Array): "png" | "jpeg" | "webp" | null {
  const at = (i: number, ...want: number[]) =>
    want.every((b, j) => bytes[i + j] === b);
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "png";
  if (at(0, 0xff, 0xd8, 0xff)) return "jpeg";
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50))
    return "webp";
  return null;
}

export async function uploadSchoolLogo({
  schoolId,
  kind,
  file,
  actorId,
}: {
  schoolId: string;
  kind: "logo" | "logo_mono";
  file: File;
  actorId: string;
}): Promise<Result<{ path: string }>> {
  const input = Buffer.from(await file.arrayBuffer());
  // The file's own bytes decide, not the type the browser declared: sharp
  // would otherwise read an SVG (which can point at other addresses), a
  // TIFF or anything else it knows (the pen test, 2026-11-28).
  if (!logoFormat(input)) return fail("A PNG, JPEG or WebP picture.");
  const { default: sharp } = await import("sharp");
  let bytes: Buffer;
  let width: number;
  let height: number;
  try {
    const out = await sharp(input, { limitInputPixels: LOGO_MAX_PIXELS })
      .rotate()
      .resize({ width: WIDTH[kind], withoutEnlargement: true })
      // A logo needs its edges: near-lossless keeps them at about half the
      // size of true lossless.
      .webp({ nearLossless: true, quality: 60, effort: 5 })
      .toBuffer({ resolveWithObject: true });
    bytes = out.data;
    width = out.info.width;
    height = out.info.height;
  } catch (error) {
    if (error instanceof Error && /pixel limit/i.test(error.message)) {
      return fail("That picture is too big. Use one under 40 megapixels.");
    }
    return fail("That file is not a picture we can read.");
  }

  const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 16);
  const path = `${schoolId}/logo/${hash}.webp`;
  const admin = getSupabaseServiceClient();
  const upload = await admin.storage.from(SCHOOL_MEDIA).upload(path, bytes, {
    contentType: "image/webp",
    cacheControl: YEAR,
    upsert: false,
  });
  if (upload.error && !/exists/i.test(upload.error.message)) {
    return fail("The upload did not go through. Try again.");
  }

  const recorded = await admin.rpc("school_set_logo", {
    p_school_id: schoolId,
    p_kind: kind,
    p_ref: { path, width, height },
    p_actor: actorId,
  });
  if (recorded.error) return fail(reasonFor(recorded.error));

  // The old file: no profile points at it any more. Best effort.
  const old = recorded.data;
  if (old && old !== path) {
    await admin.storage.from(SCHOOL_MEDIA).remove([old]);
  }
  return ok({ path });
}
