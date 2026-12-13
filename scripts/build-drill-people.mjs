/**
 * `npm run drill:people`: the people the theory drill's arm-signal cards
 * pose live in 3D (`app/components/theory-drill/arm-signal-stage.tsx`):
 * the traffic officer, a Microsoft Rocketbox avatar (MIT), converted from
 * FBX and packed light for a phone (WebP textures, meshopt), with no clips:
 * the stage poses its bones itself. The crossing marshal and the driver are
 * the lesson world's people, already built (`build-lesson-world.mjs`).
 *
 * The officer is repainted as a Kenyan traffic officer on the way
 * (`drill-people/kenya-traffic.mjs`). Sources stay outside git, in `~/Downloads/lesson-assets/drill/rocketbox/`
 * (or `LESSON_ASSETS`), one folder an avatar: its `<Avatar>.fbx` and the
 * `<prefix>_<part>_color.tga` / `_normal.tga` textures from the Rocketbox
 * repository (Assets/Avatars/Professions/<Avatar>/Export and Textures).
 * Needs `fbx2gltf` (npm, BSD) at `<sources>/tools/node_modules` or
 * `FBX2GLTF`, `sips` and `cwebp`.
 *
 * Writes `public/assets/theory-drill/models/<name>.<hash>.glb` and
 * `app/components/theory-drill/drill-people.gen.ts`, then the model types.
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

import { NodeIO } from "@gltf-transform/core";
import {
  ALL_EXTENSIONS,
  EXTMeshoptCompression,
  EXTTextureWebP,
  KHRMeshQuantization,
} from "@gltf-transform/extensions";
import { meshopt, prune, quantize, weld } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";

import { dressKenyaTraffic } from "./drill-people/kenya-traffic.mjs";

const root = join(import.meta.dirname, "..");
const src =
  process.env.LESSON_ASSETS ?? join(homedir(), "Downloads/lesson-assets");
const out = join(root, "public/assets/theory-drill/models");
const gen = join(root, "app/components/theory-drill/drill-people.gen.ts");
const fbx2gltf =
  process.env.FBX2GLTF ??
  join(src, "tools/node_modules/fbx2gltf/bin/Darwin/FBX2glTF");

/** Who, from which avatar, and how tall they stand (metres). */
const PEOPLE = {
  officer: {
    avatar: "Police_Male_01",
    height: 1.8,
    // Repainted as a Kenyan traffic officer (`drill-people/kenya-traffic.mjs`),
    // with Construction_Male_03's face.
    dress: (dir, scratch) =>
      dressKenyaTraffic(
        dir,
        join(src, "drill/rocketbox/Construction_Male_03"),
        scratch,
      ),
  },
};
/** Parts not worth their bytes at a phone's size (the holstered pistol). */
const DROP_MATERIALS = /pistol/i;

const hashOf = (buf) =>
  createHash("sha256").update(buf).digest("hex").slice(0, 10);

function webpOf(file, size, quality) {
  const scratch = mkdtempSync(join(tmpdir(), "drill-people-"));
  try {
    const png = join(scratch, "in.png");
    execFileSync(
      "sips",
      ["-s", "format", "png", "-Z", String(size), file, "--out", png],
      { stdio: "ignore" },
    );
    const done = join(scratch, "out.webp");
    execFileSync("cwebp", ["-q", String(quality), png, "-o", done], {
      stdio: "ignore",
    });
    return readFileSync(done);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO()
  .registerExtensions([
    ...ALL_EXTENSIONS,
    EXTMeshoptCompression,
    KHRMeshQuantization,
    EXTTextureWebP,
  ])
  .registerDependencies({
    "meshopt.encoder": MeshoptEncoder,
    "meshopt.decoder": MeshoptDecoder,
  });

mkdirSync(out, { recursive: true });
for (const f of readdirSync(out)) rmSync(join(out, f));
const files = {};

for (const [name, p] of Object.entries(PEOPLE)) {
  const dir = join(src, "drill/rocketbox", p.avatar);
  if (!existsSync(dir)) throw new Error(`No sources at ${dir}`);
  const scratch = mkdtempSync(join(tmpdir(), "drill-fbx-"));
  try {
    const base = join(scratch, "out");
    execFileSync(
      fbx2gltf,
      ["--binary", "--input", join(dir, `${p.avatar}.fbx`), "--output", base],
      { stdio: "ignore" },
    );
    const doc = await io.read(`${base}.glb`);
    const tgas = readdirSync(dir).filter((f) => f.endsWith(".tga"));
    const dressed = p.dress ? await p.dress(dir, scratch) : {};
    const fileOf = (tga) => dressed[tga] ?? join(dir, tga);
    for (const mesh of doc.getRoot().listMeshes()) {
      for (const prim of mesh.listPrimitives()) {
        if (DROP_MATERIALS.test(prim.getMaterial()?.getName() ?? "")) {
          prim.dispose();
        }
      }
    }
    for (const material of doc.getRoot().listMaterials()) {
      const key = material.getName().toLowerCase();
      const colour = tgas.find((f) => f.toLowerCase() === `${key}_color.tga`);
      const normal = tgas.find((f) => f.toLowerCase() === `${key}_normal.tga`);
      if (colour) {
        material
          .setBaseColorTexture(
            doc
              .createTexture(`${key}-colour`)
              .setImage(webpOf(fileOf(colour), 1024, 80))
              .setMimeType("image/webp"),
          )
          .setBaseColorFactor([1, 1, 1, 1]);
      }
      if (normal) {
        material.setNormalTexture(
          doc
            .createTexture(`${key}-normal`)
            .setImage(webpOf(fileOf(normal), 512, 85))
            .setMimeType("image/webp"),
        );
      }
      material.setRoughnessFactor(0.85).setMetallicFactor(0);
    }
    for (const a of doc.getRoot().listAnimations()) a.dispose();
    await doc.transform(
      prune(),
      weld(),
      quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeWeight: 8 }),
      prune(),
      meshopt({ encoder: MeshoptEncoder, level: "high" }),
    );
    const glb = Buffer.from(await io.writeBinary(doc));
    const file = `${name}.${hashOf(glb)}.glb`;
    writeFileSync(join(out, file), glb);
    files[name] = {
      src: `/assets/theory-drill/models/${file}`,
      height: p.height,
      credit: `Microsoft Rocketbox, ${p.avatar} (MIT)`,
    };
    console.log(`${name}: ${(glb.length / 1024).toFixed(0)} KB`);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

const entries = Object.entries(files)
  .map(
    ([name, f]) =>
      `  ${name}: {\n    src: ${JSON.stringify(f.src)},\n    height: ${f.height},\n    credit: ${JSON.stringify(f.credit)},\n  },`,
  )
  .join("\n");
writeFileSync(
  gen,
  `// Written by \`npm run drill:people\`. Do not edit.\n\n/** The drill's posed people, by name. */\nexport const DRILL_PEOPLE = {\n${entries}\n} as const;\n`,
);
execFileSync("npm", ["run", "models:types"], { cwd: root, stdio: "inherit" });
