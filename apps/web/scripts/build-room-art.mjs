/**
 * Pictures for the board's classroom (app/lib/board/room.ts) that are not a
 * school's: the road-signs chart framed on the teaching wall. The chart is
 * the one the road-signs trainer shows (with Pelican Signs' logo, as there),
 * made small enough for a wall in the 3D scene.
 *
 * Writes public/assets/board/room/signs-chart.webp.
 * Run: node scripts/build-room-art.mjs
 */
import { mkdirSync } from "node:fs";
import path from "node:path";

import sharp from "sharp";

const ROOT = process.cwd();
const OUT = path.join(ROOT, "public/assets/board/room");
mkdirSync(OUT, { recursive: true });

// The room's wall chart is the first Pelican chart as drawn (16:9), not the
// merged sheet the trainers zoom into, which is too wide for the frame.
const chart = "/assets/road-signs/road-signs.v2.svg";
await sharp(path.join(ROOT, "public", chart), { density: 96 })
  .resize(1024, 576, { fit: "contain", background: "#ffffff" })
  .flatten({ background: "#ffffff" })
  .webp({ quality: 86, effort: 6 })
  .toFile(path.join(OUT, "signs-chart.webp"));
console.log("room art ->", path.relative(ROOT, OUT));
