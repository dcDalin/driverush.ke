#!/usr/bin/env node
/**
 * Photograph the people, trees and buildings of the theory lessons' scenes
 * from Kenney's free model kits (CC0: Mini Characters, Nature Kit, City Kit
 * Commercial; `docs/asset-rights.md`). The kits are not in the repository:
 * they sit where they were downloaded, `~/Downloads/lesson-assets/<kit>/src`
 * (or `LESSON_ASSETS`), and only the small pictures made here are kept, in
 * `public/assets/lesson/props/`, listed with their sizes in the scenes' own
 * units in `app/components/lesson/custom/props.gen.ts`.
 *
 * Unlike the vehicles (`build-lesson-sprites.mjs`, from straight above),
 * these are taken from a lowered camera: a person or a tree seen from
 * straight above is a dot. None of them turns in a scene, so each is taken
 * facing the way it is used.
 *
 * Usage:
 *   npm run dev                    # terminal 1
 *   npm run build:lesson-props     # terminal 2
 *   DEV_URL=http://localhost:5734 npm run build:lesson-props
 *
 * Requires Google Chrome, as `build-car-thumbs.mjs` does.
 */
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { cp, mkdir, mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import sharp from "sharp";

const execFileAsync = promisify(execFile);

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCES =
  process.env.LESSON_ASSETS ??
  path.join(os.homedir(), "Downloads", "lesson-assets");
/** Where the dev server can serve the models from while they are shot. */
const STAGE = path.join(ROOT, "public", "_lesson-src");
const OUT_DIR = path.join(ROOT, "public", "assets", "lesson", "props");
const LIST = path.join(
  ROOT,
  "app",
  "components",
  "lesson",
  "custom",
  "props.gen.ts",
);
const DEV_URL = process.env.DEV_URL ?? "http://localhost:5730";

/** Keep in step with SIZE in `app/routes/tools/model-top.tsx`. */
const SIZE = 640;
const MAX_ATTEMPTS = 3;
/** Picture pixels per scene unit: sharp at twice a phone's width. */
const PX_PER_UNIT = 5;

const KITS = {
  people: "mini-characters/src/Models/GLB format",
  trees: "nature-kit/src/Models/GLTF format",
  buildings: "city-kit-commercial/src/Models/GLB format",
};

const walking = (turn) => `clip=walk&at=0.3&turn=${turn}&tilt=58&fill=0.7`;
const standing = (turn) => `clip=idle&at=0.2&turn=${turn}&tilt=58&fill=0.7`;

/**
 * Each picture: its name in the scenes, the model, how it is taken, and
 * how tall it stands in a scene (a saloon is 34 units long).
 */
const PROPS = [
  // People, a little larger than life so they read on a phone.
  {
    name: "woman-right",
    kit: "people",
    file: "character-female-d.glb",
    query: walking(90),
    tall: 19,
  },
  {
    name: "woman-down",
    kit: "people",
    file: "character-female-d.glb",
    query: walking(0),
    tall: 19,
  },
  {
    name: "man-right",
    kit: "people",
    file: "character-male-c.glb",
    query: walking(90),
    tall: 19,
  },
  {
    name: "man-down",
    kit: "people",
    file: "character-male-c.glb",
    query: walking(0),
    tall: 19,
  },
  {
    name: "child-down",
    kit: "people",
    file: "character-male-a.glb",
    query: walking(0),
    tall: 15,
  },
  {
    name: "child-right",
    kit: "people",
    file: "character-male-a.glb",
    query: walking(90),
    tall: 15,
  },
  {
    name: "child-waiting",
    kit: "people",
    file: "character-male-a.glb",
    query: standing(0),
    tall: 15,
  },
  // Trees for the verge.
  {
    name: "tree-oak",
    kit: "trees",
    file: "tree_oak.glb",
    query: "tilt=58&fill=0.8",
    tall: 44,
  },
  {
    name: "tree-round",
    kit: "trees",
    file: "tree_detailed.glb",
    query: "tilt=58&fill=0.8",
    tall: 40,
  },
  {
    name: "tree-palm",
    kit: "trees",
    file: "tree_palmDetailedTall.glb",
    query: "tilt=58&fill=0.8",
    tall: 46,
  },
  // Buildings, their fronts to the road.
  {
    name: "shop",
    kit: "buildings",
    file: "building-e.glb",
    query: "tilt=58&fill=0.85",
    tall: 62,
  },
  {
    name: "block-a",
    kit: "buildings",
    file: "building-a.glb",
    query: "tilt=58&fill=0.85",
    tall: 62,
  },
  {
    name: "block-b",
    kit: "buildings",
    file: "building-g.glb",
    query: "tilt=58&fill=0.85",
    tall: 62,
  },
  {
    name: "block-c",
    kit: "buildings",
    file: "building-k.glb",
    query: "tilt=58&fill=0.85",
    tall: 62,
  },
];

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

async function shoot(chrome, prop, tmp, attempt) {
  const png = path.join(tmp, `${prop.name}.png`);
  const src = `/_lesson-src/${prop.kit}/${encodeURIComponent(prop.file)}`;
  await execFileAsync(
    chrome,
    [
      "--headless=new",
      "--enable-unsafe-swiftshader",
      "--hide-scrollbars",
      "--run-all-compositor-stages-before-draw",
      "--disable-new-content-rendering-timeout",
      "--default-background-color=00000000",
      "--force-device-scale-factor=1",
      `--window-size=${SIZE},${SIZE}`,
      `--virtual-time-budget=${9000 * attempt}`,
      `--screenshot=${png}`,
      `${DEV_URL}/tools/model-top?src=${src}&${prop.query}`,
    ],
    { maxBuffer: 1024 * 1024 * 16 },
  );
  try {
    await stat(png);
  } catch {
    // Chrome gave up before the model loaded: take the shot again.
    return null;
  }
  const { channels } = await sharp(png).stats();
  if (channels.length < 4 || channels[3].max === 0) return null;
  const { data, info } = await sharp(png)
    .trim()
    .png()
    .toBuffer({ resolveWithObject: true });
  if (info.width > SIZE * 0.97 && info.height > SIZE * 0.97) return null;
  return { ...prop, data, width: info.width, height: info.height };
}

async function main() {
  const chrome = await findChrome();
  for (const dir of Object.values(KITS)) {
    try {
      await stat(path.join(SOURCES, dir));
    } catch {
      throw new Error(
        `No kit at ${path.join(SOURCES, dir)}. Download Kenney's kits (see docs/asset-rights.md) or set LESSON_ASSETS.`,
      );
    }
  }
  try {
    const res = await fetch(`${DEV_URL}/tools/model-top`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
  } catch (err) {
    throw new Error(
      `Can't reach ${DEV_URL}/tools/model-top (${err.message}). Start the app first:\n  npm run dev`,
    );
  }

  // Only the models asked for, and the pictures they wear, go on stage.
  await rm(STAGE, { recursive: true, force: true });
  for (const [kit, dir] of Object.entries(KITS)) {
    await mkdir(path.join(STAGE, kit), { recursive: true });
    for (const prop of PROPS.filter((p) => p.kit === kit)) {
      await cp(
        path.join(SOURCES, dir, prop.file),
        path.join(STAGE, kit, prop.file),
      );
    }
    try {
      await cp(
        path.join(SOURCES, dir, "Textures"),
        path.join(STAGE, kit, "Textures"),
        { recursive: true },
      );
    } catch {
      // A kit whose models carry their own colours has no Textures folder.
    }
  }

  const tmp = await mkdtemp(path.join(os.tmpdir(), "lesson-props-"));
  try {
    await mkdir(OUT_DIR, { recursive: true });
    const rows = [];
    let total = 0;
    for (const prop of PROPS) {
      process.stdout.write(`  ${prop.name.padEnd(15)} `);
      let shot = null;
      for (let attempt = 1; attempt <= MAX_ATTEMPTS && !shot; attempt += 1) {
        shot = await shoot(chrome, prop, tmp, attempt);
        if (!shot) process.stdout.write(`(blank, retry ${attempt}) `);
      }
      if (!shot) throw new Error(`${prop.name} rendered blank.`);
      const h = Math.round(prop.tall * PX_PER_UNIT);
      const w = Math.round((shot.width / shot.height) * h);
      const data = await sharp(shot.data)
        .resize(w, h)
        .webp({ quality: 86, alphaQuality: 90, effort: 6 })
        .toBuffer();
      const file = `${prop.name}.webp`;
      await writeFile(path.join(OUT_DIR, file), data);
      total += data.length;
      const v = createHash("sha1").update(data).digest("hex").slice(0, 8);
      rows.push({
        name: prop.name,
        src: `/assets/lesson/props/${file}?v=${v}`,
        w: Math.round((w / PX_PER_UNIT) * 10) / 10,
        h: prop.tall,
      });
      console.log(`${w}×${h}  ${(data.length / 1024).toFixed(1)} kB`);
    }
    const body = rows
      .map(
        (r) =>
          `  ${JSON.stringify(r.name)}: {\n    src: ${JSON.stringify(r.src)},\n    w: ${r.w},\n    h: ${r.h},\n  },`,
      )
      .join("\n");
    await writeFile(
      LIST,
      `/**\n * The lesson scenes' people, trees and buildings: pictures of Kenney's\n * free models (CC0), taken from a lowered camera\n * (\`npm run build:lesson-props\`). Made by that script: do not edit. Sizes\n * are in the scenes' own units; each stands on the middle of its bottom\n * edge.\n */\nexport const PROPS = {\n${body}\n} as const;\n\nexport type PropName = keyof typeof PROPS;\n`,
    );
    console.log(
      `\n${rows.length} pictures, ${(total / 1024).toFixed(1)} kB in all.`,
    );
  } finally {
    await rm(tmp, { recursive: true, force: true });
    await rm(STAGE, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
