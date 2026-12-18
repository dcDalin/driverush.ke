/**
 * How a school's pictures are saved (owner, 2026-11-29; the reasons are in
 * docs/schools/media.md, "Formats").
 *
 * Paint, roof boards, banners, posters and logos: crisp WebP, whichever of
 * three ways comes out smallest (`saveCrisp`). Ordinary lossy WebP halves the
 * colour detail, which smears exactly what a school pays for: red on white,
 * blue lettering, the hard edge of a stripe. Near-lossless keeps every edge;
 * its pixels packed by the lossless coder are the same picture in a file up
 * to a fifth smaller on photo-like paint (Heltz's).
 */
import { writeFileSync } from "node:fs";

import sharp from "sharp";

export const NEAR_LOSSLESS = { nearLossless: true, quality: 40, effort: 6 };
export const LOSSLESS = { lossless: true, effort: 6 };

/**
 * Saves `input` (a picture file or buffer) as the smallest crisp WebP of:
 * near-lossless; the same near-lossless pixels packed by the lossless coder
 * (identical picture, often a fifth smaller); true lossless.
 */
export async function saveCrisp(input, file) {
  const [near, exact] = await Promise.all([
    sharp(input).webp(NEAR_LOSSLESS).toBuffer(),
    sharp(input).webp(LOSSLESS).toBuffer(),
  ]);
  const repacked = await sharp(near).webp(LOSSLESS).toBuffer();
  const best = [near, repacked, exact].reduce((a, b) =>
    b.length < a.length ? b : a,
  );
  writeFileSync(file, best);
  return best.length;
}
