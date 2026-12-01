#!/usr/bin/env node
/**
 * The course road's ground in 3D (`app/components/lesson/scene3d/road-3d.tsx`):
 * three photographed surfaces from Poly Haven (CC0; `docs/asset-rights.md`),
 * each as its colour, its bumps (a normal map) and its shine (roughness),
 * cut to small tiles a phone can hold: tar, the red murram shoulder of a
 * Kenyan road, and grass.
 *
 * The downloads stay outside the repository, in
 * `~/Downloads/lesson-assets/textures/<id>/` (or `LESSON_ASSETS`), as
 * `diff.jpg`, `nor.jpg`, `rough.jpg` at 1K from api.polyhaven.com.
 *
 *   npm run build:road-textures
 */
import { mkdir } from "node:fs/promises";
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
const OUT = path.join(ROOT, "public", "assets", "lesson", "road");

/**
 * Each surface: its Poly Haven id, the name it has here, and how its colour
 * is turned (the photograph's grain kept): the grass to a living green
 * (Poly Haven's is dry), the soil to the orange-red of Kenyan murram.
 */
const SURFACES = [
  { id: "asphalt_02", name: "tar" },
  {
    id: "cracked_red_ground",
    name: "murram",
    colour: (img) =>
      img.modulate({ brightness: 1.6, saturation: 1.35, hue: -6 }),
  },
  {
    id: "leafy_grass",
    name: "grass",
    // Its light and shade, in a living green.
    colour: (img) => greenOf(img),
  },
];
const SIZE = 512;

/** The photograph's light and shade, coloured a verge green. */
async function greenOf(img) {
  const { data, info } = await img
    .clone()
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const out = Buffer.alloc(info.width * info.height * 3);
  for (let i = 0; i < info.width * info.height; i += 1) {
    const l = Math.min(1, (data[i * info.channels] / 255) * 1.35 + 0.05);
    out[i * 3] = Math.round(78 * l + 20);
    out[i * 3 + 1] = Math.round(150 * l + 30);
    out[i * 3 + 2] = Math.round(48 * l + 12);
  }
  return sharp(out, {
    raw: { width: info.width, height: info.height, channels: 3 },
  });
}

await mkdir(OUT, { recursive: true });
for (const surface of SURFACES) {
  for (const map of ["diff", "nor", "rough"]) {
    const from = path.join(SOURCES, surface.id, `${map}.jpg`);
    const to = path.join(OUT, `${surface.name}-${map}.webp`);
    let image = sharp(from).resize(SIZE, SIZE);
    if (map === "diff" && surface.colour) image = await surface.colour(image);
    await image.webp({ quality: map === "diff" ? 82 : 76 }).toFile(to);
    console.log(path.relative(ROOT, to));
  }
}
