/**
 * `npm run build:lesson-world`: the theory scenes' 3D assets, from the free
 * sources kept outside git in `~/Downloads/lesson-assets/` (or
 * `LESSON_ASSETS`), written to `public/assets/lesson/world/` with a hash of
 * their contents in the name (cached a year), and listed with their size,
 * author and licence in `app/components/lesson/world3d/world-assets.gen.ts`.
 *
 * Textures: Poly Haven's PBR maps (CC0), colour and normal, as WebP at a
 * size the scene needs (`TEXTURES`). Needs `sips` (macOS) and `cwebp`.
 * Models: see `MODELS` (glTF through gltf-transform; added as they are
 * approved).
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const src =
  process.env.LESSON_ASSETS ?? join(homedir(), "Downloads/lesson-assets");
const out = join(root, "public/assets/lesson/world");
const gen = join(root, "app/components/lesson/world3d/world-assets.gen.ts");

/** Surface: its maps, the pixels kept, and how many metres one tile covers. */
const TEXTURES = {
  tar: {
    dir: "textures/asphalt_02",
    colour: "diff.jpg",
    normal: "nor.jpg",
    size: 512,
    metres: 3.5,
    credit: "Poly Haven, asphalt_02 (CC0)",
  },
  grass: {
    dir: "textures/grass_ground",
    colour: "diff.jpg",
    normal: "nor.jpg",
    size: 512,
    metres: 3,
    credit: "Poly Haven, grass_ground (CC0)",
  },
  earth: {
    dir: "textures/cracked_red_ground",
    colour: "diff.jpg",
    normal: "nor.jpg",
    size: 512,
    metres: 3,
    credit: "Poly Haven, cracked_red_ground (CC0)",
  },
  paving: {
    dir: "textures/concrete_pavement",
    colour: "concrete_pavement_diff_1k.jpg",
    normal: null,
    size: 512,
    metres: 2,
    credit: "Poly Haven, concrete_pavement (CC0)",
  },
};

const hashOf = (buf) =>
  createHash("sha256").update(buf).digest("hex").slice(0, 10);

function webp(file, size, quality) {
  const scratch = mkdtempSync(join(tmpdir(), "lesson-world-"));
  try {
    const small = join(scratch, "small.jpg");
    execFileSync("sips", ["-Z", String(size), file, "--out", small], {
      stdio: "ignore",
    });
    const done = join(scratch, "out.webp");
    execFileSync("cwebp", ["-q", String(quality), small, "-o", done], {
      stdio: "ignore",
    });
    return readFileSync(done);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

function write(name, ext, buf) {
  const file = `${name}.${hashOf(buf)}.${ext}`;
  writeFileSync(join(out, file), buf);
  return `/assets/lesson/world/${file}`;
}

if (!existsSync(src)) {
  console.error(`No sources at ${src} (set LESSON_ASSETS).`);
  process.exit(1);
}
mkdirSync(out, { recursive: true });
for (const file of readdirSync(out)) {
  if (file.startsWith("tex-")) rmSync(join(out, file));
}

const textures = {};
let bytes = 0;
for (const [name, t] of Object.entries(TEXTURES)) {
  const colour = webp(join(src, t.dir, t.colour), t.size, 80);
  bytes += colour.length;
  const entry = {
    colour: write(`tex-${name}`, "webp", colour),
    normal: null,
    metres: t.metres,
    credit: t.credit,
  };
  if (t.normal) {
    const normal = webp(join(src, t.dir, t.normal), t.size / 2, 85);
    bytes += normal.length;
    entry.normal = write(`tex-${name}-n`, "webp", normal);
  }
  textures[name] = entry;
}

writeFileSync(
  gen,
  `/**
 * The theory scenes' 3D assets (\`npm run build:lesson-world\`): files under
 * public/assets/lesson/world, named by their contents. Do not edit.
 */
export const TEXTURES = ${JSON.stringify(textures, null, 2)} as const;

export type TextureName = keyof typeof TEXTURES;
`,
);
console.log(`Textures: ${(bytes / 1024).toFixed(0)} KB`);
