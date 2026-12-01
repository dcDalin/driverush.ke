#!/usr/bin/env node
/**
 * Photograph everything that stands up in the theory scenes, by the
 * scenes' own camera (`app/lib/lesson/iso.ts`: looking down at PITCH, no
 * perspective): the board's own cars (`public/assets/board/cars/*.glb`) in
 * their paints, and people, trees, buildings and street things from
 * Kenney's free kits (CC0; `docs/asset-rights.md`). Each thing that turns
 * is taken from FRAMES headings round the circle; the scenes pick the
 * picture for where it heads (`frameOf`).
 *
 * The kits are not in the repository: they sit where they were downloaded,
 * `~/Downloads/lesson-assets/<kit>/src` (or `LESSON_ASSETS`). They are
 * copied into `public/_lesson-src/` while the pictures are taken, and
 * removed after.
 *
 * Out: `public/assets/lesson/iso/<name>-<frame>.webp`, and the list with
 * sizes and standing points in the scenes' units,
 * `app/components/lesson/custom/iso-sprites.gen.ts`.
 *
 * Usage:
 *   npm run dev                                   # terminal 1
 *   DEV_URL=http://localhost:5735 npm run build:lesson-iso
 *   npm run build:lesson-iso -- tree-oak you      # only these
 *
 * Uses Playwright's own Chromium (`npx playwright install chromium`), one
 * page for every picture.
 */
import { createHash } from "node:crypto";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "@playwright/test";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCES =
  process.env.LESSON_ASSETS ??
  path.join(os.homedir(), "Downloads", "lesson-assets");
const STAGE = path.join(ROOT, "public", "_lesson-src");
const OUT_DIR = path.join(ROOT, "public", "assets", "lesson", "iso");
const LIST = path.join(
  ROOT,
  "app",
  "components",
  "lesson",
  "custom",
  "iso-sprites.gen.ts",
);
const DEV_URL = process.env.DEV_URL ?? "http://localhost:5730";

/** Keep in step with `app/lib/lesson/iso.ts`. */
const FRAMES = 16;
/** Keep in step with SIZE in `app/routes/tools/iso-shot.tsx`. */
const SIZE = 1024;
/** Picture pixels per scene unit: sharp at three times a phone's width. */
const PX_PER_UNIT = 4;
/** A saloon is this long in the scenes (34, drawn 1.15 times). */
const SALOON_UNITS = 39;

const KITS = {
  people: "mini-characters/src/Models/GLB format",
  nature: "nature-kit/src/Models/GLTF format",
  commercial: "city-kit-commercial/src/Models/GLB format",
  suburban: "city-kit-suburban/src/Models/GLB format",
  roads: "city-kit-roads/src/Models/GLB format",
};

const car = (name, model, paint) => ({
  name,
  src: `/assets/board/cars/${model}.glb`,
  paint: `#${paint}`,
  nose: 90,
  frames: FRAMES,
});

/** Kenney's models face +z: towards you at heading 90. */
const kit = (name, kitName, file, tall, more = {}) => ({
  name,
  src: `/_lesson-src/${kitName}/${encodeURIComponent(file)}`,
  stage: { kit: kitName, file },
  tall,
  nose: -90,
  frames: 1,
  ...more,
});

const walking = { clip: "walk", at: 0.3, frames: FRAMES };
const standing = { clip: "idle", at: 0.2, frames: FRAMES };

const LEAVES = { from: 140, to: 200, hue: 96, sat: 0.95, light: 0.78 };
const MABATI = { from: 140, to: 200, hue: 10, sat: 0.85, light: 0.8 };

const THINGS = [
  // The board's vehicles, as `build-lesson-sprites.mjs` paints them.
  car("you", "saloon", "e89a00"),
  car("saloon-white", "saloon", "f7f7f4"),
  car("car-silver", "hatchback", "c3c8cf"),
  car("car-white", "wagon", "f1f1ec"),
  car("car-blue", "crossover", "23508f"),
  car("car-grey", "suv", "5d626b"),
  car("car-red", "saloon", "a8171d"),
  car("matatu", "van", "f4f4f1"),
  car("lorry", "lorry", "e9e9e4"),
  car("pickup", "pickup", "f1f1ec"),
  // People, a little larger than life so they read on a phone.
  kit("woman-walk", "people", "character-female-d.glb", 24, walking),
  kit("woman-stand", "people", "character-female-d.glb", 24, standing),
  kit("man-walk", "people", "character-male-c.glb", 24, walking),
  kit("man-stand", "people", "character-male-c.glb", 24, standing),
  kit("child-walk", "people", "character-male-a.glb", 18, walking),
  kit("child-stand", "people", "character-male-a.glb", 18, standing),
  // Trees and the verge.
  kit("tree-oak", "nature", "tree_oak.glb", 52, { recolor: LEAVES }),
  kit("tree-round", "nature", "tree_detailed.glb", 46, { recolor: LEAVES }),
  kit("tree-palm", "nature", "tree_palmDetailedTall.glb", 60, {
    recolor: LEAVES,
  }),
  kit("tree-large", "suburban", "tree-large.glb", 50, { recolor: LEAVES }),
  kit("tree-small", "suburban", "tree-small.glb", 34, { recolor: LEAVES }),
  kit("bush", "nature", "plant_bushLarge.glb", 12, { recolor: LEAVES }),
  kit("planter", "suburban", "planter.glb", 10),
  // Street things.
  kit("lamp", "roads", "light-square.glb", 52, { frames: FRAMES }),
  kit("cone", "roads", "construction-cone.glb", 8),
  kit("barrier", "roads", "construction-barrier.glb", 12, { frames: FRAMES }),
  kit("pole", "roads", "electricity-pole.glb", 60),
  // Buildings: each turns, so its front can face the road.
  kit("shop", "commercial", "building-e.glb", 70, { frames: FRAMES }),
  kit("block-a", "commercial", "building-a.glb", 78, { frames: FRAMES }),
  kit("block-b", "commercial", "building-g.glb", 78, { frames: FRAMES }),
  kit("house-a", "suburban", "building-type-a.glb", 52, {
    frames: FRAMES,
    recolor: MABATI,
  }),
  kit("house-b", "suburban", "building-type-f.glb", 52, {
    frames: FRAMES,
    recolor: MABATI,
  }),
  kit("house-c", "suburban", "building-type-k.glb", 52, {
    frames: FRAMES,
    recolor: MABATI,
  }),
  kit("fence", "suburban", "fence-1x3.glb", 9, { frames: FRAMES }),
];

/**
 * Kenney's leaves and roofs are a mint green; ours are the green of a
 * Kenyan verge and the rust red of a mabati roof. Pixels whose hue is in
 * [from, to] are turned to `hue`, their colour and lightness scaled.
 */

async function recolor(png, rule) {
  const { data, info } = await sharp(png)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const r = data[i] / 255;
    const g = data[i + 1] / 255;
    const b = data[i + 2] / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    const d = max - min;
    if (d < 0.06) continue;
    const s = d / (1 - Math.abs(2 * l - 1));
    let h;
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
    if (h < rule.from || h > rule.to) continue;
    const s2 = Math.min(1, s * rule.sat);
    const l2 = Math.min(1, l * rule.light);
    const c = (1 - Math.abs(2 * l2 - 1)) * s2;
    const x = c * (1 - Math.abs(((rule.hue / 60) % 2) - 1));
    const m = l2 - c / 2;
    const [r1, g1, b1] =
      rule.hue < 60
        ? [c, x, 0]
        : rule.hue < 120
          ? [x, c, 0]
          : rule.hue < 180
            ? [0, c, x]
            : rule.hue < 240
              ? [0, x, c]
              : rule.hue < 300
                ? [x, 0, c]
                : [c, 0, x];
    data[i] = Math.round((r1 + m) * 255);
    data[i + 1] = Math.round((g1 + m) * 255);
    data[i + 2] = Math.round((b1 + m) * 255);
  }
  return sharp(data, { raw: info }).png().toBuffer();
}

async function stageKits(things) {
  await rm(STAGE, { recursive: true, force: true });
  // Only the models used, and the textures beside them: a whole kit is
  // thousands of files for the dev server to watch.
  const copied = new Set();
  for (const thing of things) {
    if (!thing.stage) continue;
    const { kit: name, file } = thing.stage;
    const from = path.join(SOURCES, KITS[name]);
    await cp(path.join(from, file), path.join(STAGE, name, file));
    if (!copied.has(name)) {
      copied.add(name);
      await cp(
        path.join(from, "Textures"),
        path.join(STAGE, name, "Textures"),
        {
          recursive: true,
        },
      ).catch(() => undefined);
    }
  }
}

async function shoot(page, spec) {
  const url = await page.evaluate((s) => window.isoShot(s), spec);
  const png = Buffer.from(url.split(",")[1], "base64");
  const { data, info } = await sharp(png)
    .trim({ threshold: 0 })
    .png()
    .toBuffer({ resolveWithObject: true });
  if (info.width >= SIZE - 2 || info.height >= SIZE - 2) {
    throw new Error(`${spec.src} fills the whole picture: too big`);
  }
  // Where the world's origin (the middle of the picture) is in the cut.
  const left = -(info.trimOffsetLeft ?? 0);
  const top = -(info.trimOffsetTop ?? 0);
  return {
    data,
    width: info.width,
    height: info.height,
    ax: SIZE / 2 - left,
    ay: SIZE / 2 - top,
  };
}

const r1 = (n) => Math.round(n * 10) / 10;

async function main() {
  const only = process.argv.slice(2);
  const things = only.length
    ? THINGS.filter((t) => only.includes(t.name))
    : THINGS;
  if (!things.length) throw new Error(`Nothing called ${only.join(", ")}`);

  await stageKits(things);
  await mkdir(OUT_DIR, { recursive: true });
  const browser = await chromium.launch({
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  });
  const listed = await previousList();
  try {
    const page = await browser.newPage({
      viewport: { width: SIZE, height: SIZE },
    });
    await page.goto(`${DEV_URL}/tools/iso-shot`, {
      waitUntil: "domcontentloaded",
      timeout: 120_000,
    });
    await page.waitForFunction(() => typeof window.isoShot === "function", {
      timeout: 180_000,
    });
    // One scale for every car, from the saloon's own length.
    const [, , saloonLength] = await page.evaluate(
      (src) => window.isoMeasure(src),
      "/assets/board/cars/saloon.glb",
    );
    const carUnits = SALOON_UNITS / saloonLength;

    for (const thing of things) {
      let units = carUnits;
      if (thing.tall) {
        const [, height] = await page.evaluate(
          (src) => window.isoMeasure(src),
          thing.src,
        );
        units = thing.tall / height;
      }
      const frames = [];
      for (let frame = 0; frame < thing.frames; frame += 1) {
        const heading = (frame * 360) / FRAMES;
        const shot = await shoot(page, {
          src: thing.src,
          paint: thing.paint,
          units,
          heading,
          nose: thing.nose,
          pxPerUnit: PX_PER_UNIT,
          clip: thing.clip,
          at: thing.at,
          shadow: thing.paint ? 0.42 : 0.32,
        });
        const art = thing.recolor
          ? await recolor(shot.data, thing.recolor)
          : shot.data;
        const webp = await sharp(art)
          .webp({ quality: 84, alphaQuality: 90, effort: 6 })
          .toBuffer();
        const hash = createHash("sha256")
          .update(webp)
          .digest("hex")
          .slice(0, 8);
        const file = `${thing.name}-${frame}.webp`;
        await writeFile(path.join(OUT_DIR, file), webp);
        frames.push({
          src: `/assets/lesson/iso/${file}?v=${hash}`,
          w: r1(shot.width / PX_PER_UNIT),
          h: r1(shot.height / PX_PER_UNIT),
          ax: r1(shot.ax / PX_PER_UNIT),
          ay: r1(shot.ay / PX_PER_UNIT),
        });
      }
      listed[thing.name] = frames;
      console.log(`${thing.name}: ${frames.length} pictures`);
    }
  } finally {
    await browser.close();
    await rm(STAGE, { recursive: true, force: true });
  }
  await writeList(listed);
}

async function previousList() {
  try {
    const text = await readFile(LIST, "utf8");
    const json = text.slice(
      text.indexOf("= ") + 2,
      text.lastIndexOf(" as const"),
    );
    return JSON.parse(json);
  } catch {
    return {};
  }
}

async function writeList(listed) {
  const ordered = Object.fromEntries(
    THINGS.filter((t) => listed[t.name]).map((t) => [t.name, listed[t.name]]),
  );
  const body = `/**
 * Everything that stands up in the theory scenes, photographed by the
 * scenes' own camera (\`npm run build:lesson-iso\`). Made by that script: do
 * not edit. Each thing has one picture per heading (or one for all); sizes
 * are in the scenes' units, and \`ax\`, \`ay\` is where in the picture it
 * stands on the ground.
 */
export const ISO = ${JSON.stringify(ordered)} as const;

export type IsoName = keyof typeof ISO;
`;
  await writeFile(LIST, body);
}

await main();
