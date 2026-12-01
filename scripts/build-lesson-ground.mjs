#!/usr/bin/env node
/**
 * The ground of the theory lessons' scenes: real surfaces, photographed.
 * Three free textures from Poly Haven (CC0; `docs/asset-rights.md`) are cut
 * down to small tiles that repeat without a seam and are tinted to the
 * Model Town Board's own paint, so a scene keeps the board's colours and
 * gains the grain of real tar, grass and paving.
 *
 * The textures are not in the repository: they sit where they were
 * downloaded, `~/Downloads/lesson-assets/textures/<id>/` (or under
 * `LESSON_ASSETS`). Only the tiles made here are kept, in
 * `public/assets/lesson/ground/`, listed in
 * `app/components/lesson/custom/ground.gen.ts`.
 *
 * Usage: npm run build:lesson-ground
 */
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import sharp from "sharp";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCES = path.join(
  process.env.LESSON_ASSETS ??
    path.join(os.homedir(), "Downloads", "lesson-assets"),
  "textures",
);
const OUT_DIR = path.join(ROOT, "public", "assets", "lesson", "ground");
const LIST = path.join(
  ROOT,
  "app",
  "components",
  "lesson",
  "custom",
  "ground.gen.ts",
);

/**
 * Each tile: the texture, the board colour it is tinted to (its darkest
 * and lightest), how big the tile is in pixels, and how much road one tile
 * covers in a scene (in the scenes' own units; a saloon is 34 long).
 */
const TILES = [
  {
    name: "tar",
    id: "aerial_asphalt_01",
    dark: "#121315",
    light: "#3b3d43",
    px: 384,
    units: 190,
    flat: "#17181a",
  },
  {
    name: "grass",
    id: "leafy_grass",
    dark: "#0f5d22",
    light: "#229a3d",
    px: 256,
    units: 64,
    flat: "#177a2e",
  },
  {
    name: "paving",
    id: "concrete_pavement",
    dark: "#8f8c83",
    light: "#c4c1b7",
    px: 256,
    units: 44,
    flat: "#aeaba1",
  },
];

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

async function main() {
  await mkdir(OUT_DIR, { recursive: true });
  const rows = [];
  let total = 0;
  for (const tile of TILES) {
    const src = path.join(SOURCES, tile.id, `${tile.id}_diff_1k.jpg`);
    // Its light and dark only, stretched to use the whole range, then laid
    // onto the board's colour: black becomes `dark`, white `light`.
    const { data, info } = await sharp(src)
      .resize(tile.px, tile.px)
      .greyscale()
      .normalise({ lower: 2, upper: 98 })
      .raw()
      .toBuffer({ resolveWithObject: true });
    const [d, l] = [rgb(tile.dark), rgb(tile.light)];
    const out = Buffer.alloc(info.width * info.height * 3);
    for (let i = 0; i < info.width * info.height; i += 1) {
      const t = data[i] / 255;
      for (let c = 0; c < 3; c += 1) {
        out[i * 3 + c] = Math.round(d[c] + (l[c] - d[c]) * t);
      }
    }
    const webp = await sharp(out, {
      raw: { width: info.width, height: info.height, channels: 3 },
    })
      .webp({ quality: 72, effort: 6 })
      .toBuffer();
    const file = `${tile.name}.webp`;
    await writeFile(path.join(OUT_DIR, file), webp);
    total += webp.length;
    const v = createHash("sha1").update(webp).digest("hex").slice(0, 8);
    rows.push({ ...tile, src: `/assets/lesson/ground/${file}?v=${v}` });
    console.log(
      `  ${file.padEnd(12)} ${tile.px}px  ${(webp.length / 1024).toFixed(1)} kB`,
    );
  }
  const body = rows
    .map(
      (r) =>
        `  ${r.name}: {\n    src: ${JSON.stringify(r.src)},\n    units: ${r.units},\n    flat: ${JSON.stringify(r.flat)},\n  },`,
    )
    .join("\n");
  await writeFile(
    LIST,
    `/**\n * The lesson scenes' ground: tiles of real tar, grass and paving (Poly\n * Haven, CC0), tinted to the board's paint (\`npm run build:lesson-ground\`).\n * Made by that script: do not edit. \`units\` is how much of a scene one tile\n * covers; \`flat\` is the plain colour it stands in for.\n */\nexport const GROUND = {\n${body}\n} as const;\n\nexport type GroundName = keyof typeof GROUND;\n`,
  );
  console.log(
    `\n${rows.length} tiles, ${(total / 1024).toFixed(1)} kB in all.`,
  );
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
