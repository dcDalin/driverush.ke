#!/usr/bin/env node
/**
 * Photograph the board's own vehicles from straight above, for the theory
 * lessons' scenes: the real models (`public/assets/board/cars/*.glb`), so a
 * lesson's road carries the same cars as the Model Town Board. Each comes
 * out as a small clear-backed picture with its shadow under it, all at one
 * scale (the lorry stays bigger than the saloon), in
 * `public/assets/lesson/vehicles/`, and listed with its size in the scenes'
 * own units in `app/components/lesson/custom/sprites.gen.ts`.
 *
 * Usage:
 *   npm run dev                      # terminal 1
 *   npm run build:lesson-sprites     # terminal 2
 *   DEV_URL=http://localhost:5734 npm run build:lesson-sprites
 *
 * After a vehicle's model changes, run this again; the pictures are named
 * by content (`?v=` in the list), so phones pick the new ones up.
 *
 * Requires Google Chrome, as `build-car-thumbs.mjs` does.
 */
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import sharp from "sharp";

const execFileAsync = promisify(execFile);

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT_DIR = path.join(ROOT, "public", "assets", "lesson", "vehicles");
const LIST = path.join(
  ROOT,
  "app",
  "components",
  "lesson",
  "custom",
  "sprites.gen.ts",
);
const DEV_URL = process.env.DEV_URL ?? "http://localhost:5730";

/** Keep in step with WIDTH and HEIGHT in `app/routes/tools/car-thumb.tsx`. */
const WIDTH = 640;
const HEIGHT = 400;
const SCALE = 2;
const MAX_ATTEMPTS = 4;

/**
 * Each picture: its name in the scenes, the board vehicle it is, and its
 * paint. "you" wears the board's own player colour.
 */
const SPRITES = [
  { name: "you", car: "saloon", base: "e89a00" },
  // White, for the course road: it is tinted there to a school's own colour.
  { name: "saloon-white", car: "saloon", base: "f7f7f4" },
  { name: "car-silver", car: "hatchback", base: "c3c8cf" },
  { name: "car-white", car: "wagon", base: "f1f1ec" },
  { name: "car-blue", car: "crossover", base: "23508f" },
  { name: "car-grey", car: "suv", base: "5d626b" },
  { name: "car-red", car: "saloon", base: "a8171d" },
  { name: "matatu", car: "van", base: "f4f4f1" },
  { name: "lorry", car: "lorry", base: "e9e9e4" },
  { name: "pickup", car: "pickup", base: "f1f1ec" },
];

/** The scenes' own units: a saloon is this long in them. */
const SALOON_UNITS = 34;
/** Picture pixels per unit: sharp at twice a phone's width. */
const PX_PER_UNIT = 5;
/**
 * The shadow: straight under the vehicle (it turns with the vehicle in a
 * scene, so it cannot fall to one side), and how soft.
 */
const SHADOW = { dy: 0, blur: 1.8, opacity: 0.5, pad: 5 };

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].filter(Boolean);

async function findChrome() {
  for (const candidate of CHROME_CANDIDATES) {
    try {
      await stat(candidate);
      return candidate;
    } catch {
      // try the next one
    }
  }
  throw new Error("No Chrome found. Set CHROME_PATH to your browser binary.");
}

/** One vehicle from straight above, nose to the right, cut to its edges. */
async function shoot(chrome, sprite, tmp, attempt) {
  const png = path.join(tmp, `${sprite.name}.png`);
  const url = `${DEV_URL}/tools/car-thumb?car=${sprite.car}&base=${sprite.base}&tilt=90&heading=90&dist=14`;
  await execFileAsync(
    chrome,
    [
      "--headless=new",
      "--enable-unsafe-swiftshader",
      "--hide-scrollbars",
      "--run-all-compositor-stages-before-draw",
      "--disable-new-content-rendering-timeout",
      "--default-background-color=00000000",
      `--force-device-scale-factor=${SCALE}`,
      `--window-size=${WIDTH},${HEIGHT}`,
      `--virtual-time-budget=${12000 * attempt}`,
      `--screenshot=${png}`,
      url,
    ],
    { maxBuffer: 1024 * 1024 * 16 },
  );
  const { channels } = await sharp(png).stats();
  if (channels.length < 4 || channels[3].max === 0) return null;
  const { data, info } = await sharp(png)
    .trim()
    .png()
    .toBuffer({ resolveWithObject: true });
  if (info.width > WIDTH * SCALE * 0.9 || info.height > HEIGHT * SCALE * 0.9) {
    return null;
  }
  return { ...sprite, data, width: info.width, height: info.height };
}

/** The vehicle with a soft shadow of its own shape under it. */
async function withShadow(body, width, height) {
  const pad = Math.round(SHADOW.pad * PX_PER_UNIT);
  const dy = Math.round(SHADOW.dy * PX_PER_UNIT);
  const full = { width: width + pad * 2, height: height + pad * 2 };
  // The shadow: the vehicle's own outline, dark, moved down and blurred.
  const { data: rgba } = await sharp(body)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const shadow = Buffer.alloc(full.width * full.height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const a = rgba[(y * width + x) * 4 + 3];
      if (a === 0) continue;
      const at = ((y + pad + dy) * full.width + x + pad) * 4;
      shadow[at] = 8;
      shadow[at + 1] = 9;
      shadow[at + 2] = 12;
      shadow[at + 3] = Math.round(a * SHADOW.opacity);
    }
  }
  const soft = await sharp(shadow, { raw: { ...full, channels: 4 } })
    .blur(SHADOW.blur * PX_PER_UNIT)
    .png()
    .toBuffer();
  return {
    ...full,
    pad,
    data: await sharp(soft)
      .composite([{ input: body, left: pad, top: pad }])
      .webp({ quality: 86, alphaQuality: 90, effort: 6 })
      .toBuffer(),
  };
}

async function main() {
  const chrome = await findChrome();
  try {
    const res = await fetch(`${DEV_URL}/tools/car-thumb`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
  } catch (err) {
    throw new Error(
      `Can't reach ${DEV_URL}/tools/car-thumb (${err.message}). Start the app first:\n  npm run dev`,
    );
  }

  const tmp = await mkdtemp(path.join(os.tmpdir(), "lesson-sprites-"));
  const shots = [];
  try {
    for (const sprite of SPRITES) {
      process.stdout.write(`  ${sprite.name.padEnd(12)} `);
      let shot = null;
      for (let attempt = 1; attempt <= MAX_ATTEMPTS && !shot; attempt += 1) {
        shot = await shoot(chrome, sprite, tmp, attempt);
        if (!shot) process.stdout.write(`(blank, retry ${attempt}) `);
      }
      if (!shot) throw new Error(`${sprite.name} rendered blank.`);
      console.log(`${shot.width}×${shot.height}`);
      shots.push(shot);
    }

    const saloon = shots.find((s) => s.name === "you");
    const unitsPerPx = SALOON_UNITS / saloon.width;
    await mkdir(OUT_DIR, { recursive: true });
    const rows = [];
    let total = 0;
    for (const shot of shots) {
      const length = shot.width * unitsPerPx;
      const breadth = shot.height * unitsPerPx;
      const w = Math.round(length * PX_PER_UNIT);
      const h = Math.round(breadth * PX_PER_UNIT);
      const body = await sharp(shot.data).resize(w, h).png().toBuffer();
      const out = await withShadow(body, w, h);
      const file = `${shot.name}.webp`;
      await writeFile(path.join(OUT_DIR, file), out.data);
      total += out.data.length;
      const v = createHash("sha1").update(out.data).digest("hex").slice(0, 8);
      rows.push({
        name: shot.name,
        src: `/assets/lesson/vehicles/${file}?v=${v}`,
        // The vehicle itself, nose to tail and side to side, in scene units.
        length: Math.round(length * 10) / 10,
        breadth: Math.round(breadth * 10) / 10,
        // The whole picture (the shadow's margin included), in scene units.
        w: Math.round((out.width / PX_PER_UNIT) * 10) / 10,
        h: Math.round((out.height / PX_PER_UNIT) * 10) / 10,
      });
      console.log(
        `  ${file.padEnd(18)} ${out.width}×${out.height}  ${(out.data.length / 1024).toFixed(1)} kB`,
      );
    }

    const body = rows
      .map(
        (r) =>
          `  ${JSON.stringify(r.name)}: {\n    src: ${JSON.stringify(r.src)},\n    length: ${r.length},\n    breadth: ${r.breadth},\n    w: ${r.w},\n    h: ${r.h},\n  },`,
      )
      .join("\n");
    await writeFile(
      LIST,
      `/**\n * The lesson scenes' vehicles: the board's own models photographed from\n * straight above (\`npm run build:lesson-sprites\`). Made by that script: do\n * not edit. Sizes are in the scenes' own units; \`w\` and \`h\` are the whole\n * picture, with the margin its shadow falls in.\n */\nexport const SPRITES = {\n${body}\n} as const;\n\nexport type SpriteName = keyof typeof SPRITES;\n`,
    );
    console.log(
      `\n${rows.length} pictures, ${(total / 1024).toFixed(1)} kB in all.`,
    );
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
