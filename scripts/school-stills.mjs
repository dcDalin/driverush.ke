#!/usr/bin/env node
/**
 * Saves a school's board still, captured at twice the card size by
 * `SPONSOR=<slug> SCALE=2 npm run build:og -- board-3d`, as the two WebP
 * stills its livery folder keeps: `stills/poster-2400.webp` and
 * `stills/poster.webp` (`board-thumb.tsx` offers both with srcset). The
 * social card (`stills/og.jpg`) stays a JPEG; see build-og-images.mjs.
 *
 *   node scripts/school-stills.mjs heltz public/og/board-3d-heltz.png
 */
import { existsSync } from "node:fs";
import path from "node:path";

import { saveStills } from "./sponsor-art/encode.mjs";

const [slug, capture] = process.argv.slice(2);
if (!slug || !capture || !existsSync(capture)) {
  console.error("Usage: node scripts/school-stills.mjs <slug> <capture.png>");
  process.exit(1);
}
const dir = path.join("seed/fixtures/liveries", slug, "stills");
if (!existsSync(dir)) {
  console.error(`No livery folder at ${path.dirname(dir)}`);
  process.exit(1);
}
await saveStills(capture, dir);
console.log(`${slug}: stills/poster-2400.webp, stills/poster.webp`);
