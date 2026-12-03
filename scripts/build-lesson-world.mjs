/**
 * `npm run build:lesson-world`: the theory scenes' 3D assets, from the free
 * sources kept outside git in `~/Downloads/lesson-assets/` (or
 * `LESSON_ASSETS`), written to `public/assets/lesson/world/` with a hash of
 * their contents in the name (cached a year), and listed with their size,
 * author and licence in `app/components/lesson/world3d/world-assets.gen.ts`.
 *
 * Textures: Poly Haven's PBR maps (CC0), colour and normal, as WebP at a
 * size the scene needs (`TEXTURES`). Needs `sips` (macOS) and `cwebp`.
 * People and animals: Microsoft Rocketbox (MIT), FBX converted with
 * FBX2glTF (`FBX2GLTF`, default the npm package's binary under
 * `<sources>/tools`), textures attached as WebP, the walk, idle and run
 * clips merged in with the root's travel taken out (the scene moves them),
 * meshopt-packed. See `PEOPLE` and `ANIMALS`.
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
import { basename, join } from "node:path";

import { NodeIO } from "@gltf-transform/core";
import {
  EXTMeshoptCompression,
  EXTTextureWebP,
  KHRMeshQuantization,
} from "@gltf-transform/extensions";
import {
  dedup,
  meshopt,
  prune,
  quantize,
  resample,
  simplify,
  weld,
} from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";

const root = join(import.meta.dirname, "..");
const src =
  process.env.LESSON_ASSETS ?? join(homedir(), "Downloads/lesson-assets");
const out = join(root, "public/assets/lesson/world");
const gen = join(root, "app/components/lesson/world3d/world-assets.gen.ts");

/** Surface: its maps, the pixels kept, and how many metres one tile covers. */
const TEXTURES = {
  // Worn, sun-bleached tar, as most Kenyan roads are.
  tar: {
    dir: "world/polyhaven/textures/worn_asphalt",
    colour: "diff.jpg",
    normal: "nor.jpg",
    size: 512,
    metres: 3.5,
    credit: "Poly Haven, worn_asphalt (CC0)",
  },
  // Dry, patchy roadside grass.
  grass: {
    dir: "world/polyhaven/textures/sparse_grass",
    colour: "diff.jpg",
    normal: "nor.jpg",
    size: 512,
    metres: 3,
    credit: "Poly Haven, sparse_grass (CC0)",
  },
  // Red murram with stones, the verge of every Kenyan road.
  earth: {
    dir: "world/polyhaven/textures/red_laterite_soil_stones",
    colour: "diff.jpg",
    normal: "nor.jpg",
    size: 512,
    metres: 2.5,
    credit: "Poly Haven, red_laterite_soil_stones (CC0)",
  },
  paving: {
    dir: "textures/concrete_pavement",
    colour: "concrete_pavement_diff_1k.jpg",
    normal: null,
    size: 512,
    metres: 2,
    credit: "Poly Haven, concrete_pavement (CC0)",
  },
  // A duka's walls, mabati roof and shutters.
  plaster: {
    dir: "world/polyhaven/textures/painted_plaster_wall",
    colour: "diff.jpg",
    normal: "nor.jpg",
    size: 512,
    metres: 2.5,
    credit: "Poly Haven, painted_plaster_wall (CC0)",
  },
  mabati: {
    dir: "world/polyhaven/textures/corrugated_iron",
    colour: "diff.jpg",
    normal: "nor.jpg",
    size: 512,
    metres: 1.5,
    credit: "Poly Haven, corrugated_iron (CC0)",
  },
  "mabati-rust": {
    dir: "world/polyhaven/textures/rusty_corrugated_iron",
    colour: "diff.jpg",
    normal: "nor.jpg",
    size: 512,
    metres: 1.5,
    credit: "Poly Haven, rusty_corrugated_iron (CC0)",
  },
  shutter: {
    dir: "world/polyhaven/textures/painted_metal_shutter",
    colour: "diff.jpg",
    normal: "nor.jpg",
    size: 512,
    metres: 2.5,
    credit: "Poly Haven, painted_metal_shutter (CC0)",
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

function webpOf(file, size, quality, alpha = false) {
  // sips reads TGA; it writes PNG so an alpha channel survives to cwebp.
  const scratch = mkdtempSync(join(tmpdir(), "lesson-world-"));
  try {
    const png = join(scratch, "in.png");
    execFileSync(
      "sips",
      ["-s", "format", "png", "-Z", String(size), file, "--out", png],
      { stdio: "ignore" },
    );
    const done = join(scratch, "out.webp");
    const args = ["-q", String(quality)];
    if (alpha) args.push("-alpha_q", "90");
    execFileSync("cwebp", [...args, png, "-o", done], { stdio: "ignore" });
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
  if (/^(tex|person|animal|prop|sky|model)-/.test(file))
    rmSync(join(out, file));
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

// ---- people and animals (Rocketbox, MIT) -------------------------------------

const rocketbox = join(src, "world/rocketbox");
const fbx2gltf =
  process.env.FBX2GLTF ??
  join(src, "tools/node_modules/fbx2gltf/bin/Darwin/FBX2glTF");

/** Who: the avatar's folder, its clips (by sex), how tall they stand (m). */
const PEOPLE = {
  man: { avatar: "Male_Adult_04", clips: "m", height: 1.76 },
  "man-2": { avatar: "Male_Adult_12", clips: "m", height: 1.74 },
  "man-3": { avatar: "Male_Adult_18", clips: "m", height: 1.72 },
  woman: { avatar: "Female_Party_02", clips: "f", height: 1.64 },
  "woman-2": { avatar: "Female_Adult_11", clips: "f", height: 1.66 },
  child: { avatar: "Male_Child_02", clips: "m", height: 1.3 },
};
const CLIPS = {
  m: {
    walk: "m_walk_neutral_01",
    idle: "m_idle_neutral_01",
    run: "m_run_fast_01",
  },
  f: { walk: "f_walk_neutral_01", idle: "f_idle_neutral_01" },
};
const ANIMALS = {
  goat: { dir: "Goat_Brown_01", length: 1.3 },
  donkey: { dir: "Donkey_Grey_01", length: 1.9 },
  chicken: { dir: "Bird_Chicken_Brown_01", length: 0.45 },
  cow: { dir: "Cow_Brown_01", length: 2.4 },
};

await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
const io = new NodeIO()
  .registerExtensions([
    EXTMeshoptCompression,
    KHRMeshQuantization,
    EXTTextureWebP,
  ])
  .registerDependencies({ "meshopt.encoder": MeshoptEncoder });

function convert(fbx) {
  const scratch = mkdtempSync(join(tmpdir(), "lesson-fbx-"));
  const outBase = join(scratch, "out");
  execFileSync(fbx2gltf, ["--binary", "--input", fbx, "--output", outBase], {
    stdio: "ignore",
  });
  return { file: `${outBase}.glb`, scratch };
}

/** The textures beside a model, by material: `<prefix>_<part>_color.tga`. */
function attachTextures(doc, dir, size) {
  const files = readdirSync(dir).filter((f) => f.endsWith(".tga"));
  for (const material of doc.getRoot().listMaterials()) {
    const name = material.getName().toLowerCase();
    const colour = files.find((f) => f.toLowerCase() === `${name}_color.tga`);
    if (colour) {
      const opacity = name.includes("opacity");
      const tex = doc
        .createTexture(`${name}-colour`)
        .setImage(
          webpOf(join(dir, colour), opacity ? size / 2 : size, 80, opacity),
        )
        .setMimeType("image/webp");
      material.setBaseColorTexture(tex).setBaseColorFactor([1, 1, 1, 1]);
      if (opacity) material.setAlphaMode("MASK").setAlphaCutoff(0.5);
    }
    const normal = files.find((f) => f.toLowerCase() === `${name}_normal.tga`);
    if (normal) {
      const tex = doc
        .createTexture(`${name}-normal`)
        .setImage(webpOf(join(dir, normal), size / 2, 85))
        .setMimeType("image/webp");
      material.setNormalTexture(tex);
    }
    material.setRoughnessFactor(0.85).setMetallicFactor(0);
  }
}

/** Copies one clip into `doc`, bone by bone (Rocketbox's rigs share names). */
async function addClip(doc, fbx, name) {
  const { file, scratch } = convert(fbx);
  try {
    const clipDoc = await io.read(file);
    const nodes = new Map(
      doc
        .getRoot()
        .listNodes()
        .map((n) => [n.getName(), n]),
    );
    const [from] = clipDoc.getRoot().listAnimations();
    if (!from) throw new Error(`${fbx}: no clip`);
    const clip = doc.createAnimation(name);
    const buffer = doc.getRoot().listBuffers()[0];
    const copy = (acc) =>
      doc
        .createAccessor()
        .setType(acc.getType())
        .setArray(acc.getArray().slice())
        .setBuffer(buffer);
    for (const channel of from.listChannels()) {
      const target = nodes.get(channel.getTargetNode()?.getName());
      if (!target) continue;
      const path = channel.getTargetPath();
      const sampler = channel.getSampler();
      const output = copy(sampler.getOutput());
      // The root walks forward in the file: the scene moves it instead,
      // so only its bob up and down is kept.
      if (target.getName() === "Bip01" && path === "translation") {
        const a = output.getArray();
        const x0 = a[0];
        const z0 = a[2];
        for (let i = 0; i < a.length; i += 3) {
          a[i] = x0;
          a[i + 2] = z0;
        }
      }
      const s = doc
        .createAnimationSampler()
        .setInput(copy(sampler.getInput()))
        .setOutput(output)
        .setInterpolation(sampler.getInterpolation());
      clip
        .addSampler(s)
        .addChannel(
          doc
            .createAnimationChannel()
            .setTargetNode(target)
            .setTargetPath(path)
            .setSampler(s),
        );
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

async function pack(doc) {
  for (const a of doc.getRoot().listAnimations()) {
    if (!a.getName() || a.getName().startsWith("Take")) a.dispose();
  }
  await doc.transform(
    prune(),
    resample(),
    weld(),
    quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeWeight: 8 }),
    prune(),
    meshopt({ encoder: MeshoptEncoder, level: "high" }),
  );
  return Buffer.from(await io.writeBinary(doc));
}

const people = {};
const animals = {};
if (existsSync(rocketbox)) {
  for (const [name, p] of Object.entries(PEOPLE)) {
    const dir = join(rocketbox, "avatars", p.avatar);
    const { file, scratch } = convert(join(dir, `${p.avatar}.fbx`));
    try {
      const doc = await io.read(file);
      attachTextures(doc, dir, 1024);
      for (const [clip, base] of Object.entries(CLIPS[p.clips])) {
        await addClip(doc, join(rocketbox, "clips", `${base}.fbx`), clip);
      }
      const glb = await pack(doc);
      bytes += glb.length;
      people[name] = {
        src: write(`person-${name}`, "glb", glb),
        height: p.height,
        clips: Object.keys(CLIPS[p.clips]),
        credit: `Microsoft Rocketbox, ${p.avatar} (MIT)`,
      };
      console.log(`person ${name}: ${(glb.length / 1024).toFixed(0)} KB`);
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  }
  for (const [name, a] of Object.entries(ANIMALS)) {
    const dir = join(rocketbox, "animals", a.dir);
    const fbx = readdirSync(dir).find((f) => f.endsWith(".fbx"));
    const { file, scratch } = convert(join(dir, fbx));
    try {
      const doc = await io.read(file);
      attachTextures(doc, dir, 512);
      const glb = await pack(doc);
      bytes += glb.length;
      animals[name] = {
        src: write(`animal-${name}`, "glb", glb),
        length: a.length,
        credit: `Microsoft Rocketbox, ${basename(a.dir)} (MIT)`,
      };
      console.log(`animal ${name}: ${(glb.length / 1024).toFixed(0)} KB`);
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  }
}

// ---- props: Poly Haven models (CC0) ------------------------------------------

/** A glTF from Poly Haven: its folder, how tall it stands (m). */
const PROPS = {
  "street-lamp": {
    dir: "street_lamp_02",
    height: 7,
    credit: "Poly Haven, street_lamp_02 (CC0)",
  },
  shrub: { dir: "shrub_03", height: 1.3, credit: "Poly Haven, shrub_03 (CC0)" },
  football: {
    dir: "football",
    height: 0.22,
    credit: "Poly Haven, football (CC0)",
  },
};

const props = {};
const ph = join(src, "world/polyhaven/models");
if (existsSync(ph)) {
  for (const [name, p] of Object.entries(PROPS)) {
    const dir = join(ph, p.dir);
    const gltf = readdirSync(dir).find((f) => f.endsWith(".gltf"));
    const doc = await io.read(join(dir, gltf));
    for (const texture of doc.getRoot().listTextures()) {
      const uri = texture.getURI();
      const file = uri && existsSync(join(dir, uri)) ? join(dir, uri) : null;
      if (!file) continue;
      const normal = /nor/i.test(uri);
      texture
        .setImage(webpOf(file, normal ? 256 : 512, normal ? 85 : 80))
        .setMimeType("image/webp")
        .setURI("");
    }
    const glb = await pack(doc);
    bytes += glb.length;
    props[name] = {
      src: write(`prop-${name}`, "glb", glb),
      height: p.height,
      credit: p.credit,
    };
    console.log(`prop ${name}: ${(glb.length / 1024).toFixed(0)} KB`);
  }
}

// ---- Sketchfab picks (CC BY 4.0), downloaded by the owner ----------------------

/**
 * Each pick: its folder under `world/sketchfab/` (the glTF or GLB Sketchfab
 * gives), the share of triangles to keep, how big it stands (m: `height`
 * or `length`), and the materials or nodes that carry a brand to take out
 * (`strip`, matched by name). Skipped when the folder is not there yet.
 */
const SKETCHFAB = {
  boda: {
    dir: "pulsar-135",
    keep: 0.35,
    length: 2.0,
    strip: /decal|logo|bajaj|pulsar|plate/i,
    credit: "Pulsar 135 LS by EmanuelRestrepoVelez (CC BY 4.0), changed",
  },
  bus: {
    dir: "kenyan-bus-nganya",
    keep: 0.6,
    length: 8.5,
    strip: /logo|plate/i,
    credit: "Kenyan Bus/nganya by oluocharnold2005 (CC BY 4.0), changed",
  },
  tuktuk: {
    dir: "auto-rickshaw",
    keep: 0.15,
    length: 2.6,
    strip: /plate/i,
    credit: "Indian Auto Rickshaw by doron_altaratz (CC BY 4.0), changed",
  },
  zebu: {
    dir: "zebu-bull",
    keep: 0.4,
    length: 2.3,
    strip: null,
    credit: "Zebu Bull by MilySonaManohar (CC BY 4.0), changed",
  },
  acacia: {
    dir: "acacia-tree",
    keep: 0.5,
    height: 7,
    strip: null,
    credit: "Acacia tree by evolveduk (CC BY 4.0), changed",
  },
  tree: {
    dir: "realistic-tree",
    keep: 0.4,
    height: 8,
    strip: null,
    credit: "Realistic Tree by danielpetrov (CC BY 4.0), changed",
  },
  barrier: {
    dir: "concrete-barrier",
    keep: 0.6,
    length: 2,
    strip: /graffiti/i,
    credit:
      "concrete road barrier photoscanned by widthRider (CC BY 4.0), changed",
  },
};

const models = {};
const sketchfab = join(src, "world/sketchfab");
for (const [name, m] of Object.entries(SKETCHFAB)) {
  const dir = join(sketchfab, m.dir);
  if (!existsSync(dir)) continue;
  const found = readdirSync(dir, { recursive: true }).find((f) =>
    /\.(glb|gltf)$/i.test(String(f)),
  );
  if (!found) {
    console.warn(`sketchfab ${name}: no .glb/.gltf in ${dir}`);
    continue;
  }
  const file = join(dir, String(found));
  const doc = await io.read(file);
  const root = doc.getRoot();
  // Brands, plates and graffiti out, as their authors' licences allow.
  if (m.strip) {
    for (const node of root.listNodes()) {
      const mat = node.getMesh()?.listPrimitives()[0]?.getMaterial();
      if (
        m.strip.test(node.getName()) ||
        (mat && m.strip.test(mat.getName()))
      ) {
        node.setMesh(null);
      }
    }
  }
  const base = join(dir, String(found), "..");
  for (const texture of root.listTextures()) {
    const uri = texture.getURI();
    const onDisk = uri ? join(base, decodeURIComponent(uri)) : null;
    const normal = /nor/i.test(texture.getName() + uri);
    if (onDisk && existsSync(onDisk)) {
      texture
        .setImage(webpOf(onDisk, normal ? 512 : 1024, 80))
        .setMimeType("image/webp")
        .setURI("");
    }
  }
  await doc.transform(
    dedup(),
    weld(),
    simplify({ simplifier: MeshoptSimplifier, ratio: m.keep, error: 0.002 }),
  );
  const glb = await pack(doc);
  bytes += glb.length;
  models[name] = {
    src: write(`model-${name}`, "glb", glb),
    ...(m.height ? { height: m.height } : { length: m.length }),
    credit: m.credit,
  };
  console.log(`sketchfab ${name}: ${(glb.length / 1024).toFixed(0)} KB`);
}

// ---- skies: Poly Haven HDRIs (CC0) --------------------------------------------

const SKIES = {
  day: "rural_asphalt_road",
  dusk: "sunset_jhbcentral",
  night: "preller_drive",
};
const skies = {};
const hdri = join(src, "world/polyhaven/hdri");
if (existsSync(hdri)) {
  for (const [light, id] of Object.entries(SKIES)) {
    const buf = readFileSync(join(hdri, `${id}_1k.hdr`));
    bytes += buf.length;
    skies[light] = {
      src: write(`sky-${light}`, "hdr", buf),
      credit: `Poly Haven, ${id} (CC0)`,
    };
  }
}

writeFileSync(
  gen,
  `/**
 * The theory scenes' 3D assets (\`npm run build:lesson-world\`): files under
 * public/assets/lesson/world, named by their contents. Do not edit.
 */
export const TEXTURES = ${JSON.stringify(textures, null, 2)} as const;

export type TextureName = keyof typeof TEXTURES;

export const PEOPLE_FILES = ${JSON.stringify(people, null, 2)} as const;

export const ANIMAL_FILES = ${JSON.stringify(animals, null, 2)} as const;

export const PROP_FILES = ${JSON.stringify(props, null, 2)} as const;

export const SKY_FILES = ${JSON.stringify(skies, null, 2)} as const;

/** Sketchfab picks the owner has downloaded (empty until they are in). */
export const MODEL_FILES: Readonly<
  Record<string, { src: string; height?: number; length?: number; credit: string }>
> = ${JSON.stringify(models, null, 2)};
`,
);
console.log(`Textures: ${(bytes / 1024).toFixed(0)} KB`);
