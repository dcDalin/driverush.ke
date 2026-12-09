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
import { pathToFileURL } from "node:url";

import { NodeIO } from "@gltf-transform/core";
import {
  ALL_EXTENSIONS,
  EXTMeshoptCompression,
  EXTTextureWebP,
  KHRMeshQuantization,
} from "@gltf-transform/extensions";
import {
  dedup,
  flatten,
  join as joinMeshes,
  meshopt,
  metalRough,
  prune,
  quantize,
  resample,
  simplify,
  weld,
} from "@gltf-transform/functions";
import {
  MeshoptDecoder,
  MeshoptEncoder,
  MeshoptSimplifier,
} from "meshoptimizer";

import { shrinkRgbe } from "./lib/rgbe.mjs";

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

// A section whose sources are not on this machine keeps what was built
// before (its files and its entries): only what can be rebuilt is.
const previous = existsSync(gen) ? await import(pathToFileURL(gen).href) : {};
const have = {
  tex: Object.values(TEXTURES).every((t) => existsSync(join(src, t.dir))),
  person: existsSync(join(src, "world/rocketbox")),
  animal: existsSync(join(src, "world/rocketbox")),
  prop: existsSync(join(src, "world/polyhaven/models")),
  sky: existsSync(join(src, "world/polyhaven/hdri")),
};
for (const file of readdirSync(out)) {
  const kind = /^(tex|person|animal|prop|sky)-/.exec(file)?.[1];
  if (kind && have[kind]) rmSync(join(out, file));
}
for (const [kind, ok] of Object.entries(have)) {
  if (!ok) console.log(`${kind}: no sources here, kept as built`);
}

const textures = have.tex ? {} : { ...previous.TEXTURES };
let bytes = 0;
for (const [name, t] of have.tex ? Object.entries(TEXTURES) : []) {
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

/**
 * Vertex colours as RGB only: some packs keep wind weights in the alpha
 * (0 for most leaves), which three.js takes as transparency, cutting every
 * leaf away.
 */
function rgbColours(doc) {
  const root = doc.getRoot();
  for (const mesh of root.listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const colour = prim.getAttribute("COLOR_0");
      if (!colour || colour.getType() !== "VEC4") continue;
      const rgb = new Float32Array(colour.getCount() * 3);
      const el = [];
      for (let i = 0; i < colour.getCount(); i += 1) {
        colour.getElement(i, el);
        rgb.set([el[0], el[1], el[2]], i * 3);
      }
      prim.setAttribute(
        "COLOR_0",
        doc
          .createAccessor()
          .setType("VEC3")
          .setArray(rgb)
          .setBuffer(root.listBuffers()[0]),
      );
    }
  }
}

/** A clip gone, with every key it held (prune leaves them behind). */
function dropClip(clip) {
  for (const sampler of clip.listSamplers()) {
    sampler.getInput()?.dispose();
    sampler.getOutput()?.dispose();
    sampler.dispose();
  }
  for (const channel of clip.listChannels()) channel.dispose();
  clip.dispose();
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
  // Anything orphaned along the way (dropped clips' keys) is not written.
  for (const a of doc.getRoot().listAccessors()) {
    if (a.listParents().every((p) => p.propertyType === "Root")) a.dispose();
  }
  return Buffer.from(await io.writeBinary(doc));
}

const people = have.person ? {} : { ...previous.PEOPLE_FILES };
const animals = have.animal ? {} : { ...previous.ANIMAL_FILES };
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

const props = have.prop ? {} : { ...previous.PROP_FILES };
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
    keep: 0.25,
    error: 0.01,
    length: 2.0,
    strip: /decal|logo|bajaj|pulsar|plate/i,
    credit: "Pulsar 135 LS by EmanuelRestrepoVelez (CC BY 4.0), changed",
  },
  bus: {
    dir: "kenyan-bus-nganya",
    // Out until the owner decides: 242k triangles that will not simplify,
    // and part names that look like a game rip (docs/asset-rights.md).
    skip: true,
    keep: 0.03,
    join: true,
    error: 0.25,
    length: 8.5,
    strip: /logo|plate/i,
    credit: "Isuzu NQR Kenyan nganya by samydepapelo3 (CC BY 4.0), changed",
  },
  tuktuk: {
    dir: "auto-rickshaw",
    // Out: the scan takes its ground and a wall with it.
    skip: true,
    texture: 512,
    keep: 0.15,
    length: 2.6,
    strip: /plate/i,
    credit: "Indian Auto Rickshaw by doron_altaratz (CC BY 4.0), changed",
  },
  zebu: {
    dir: "zebu-bull",
    keep: 0.3,
    error: 0.01,
    texture: 256,
    // One clip, the walk (1.1 s); the other three are 750 KB of grazing.
    clips: { walk: /Base Layer\.003$/ },
    // Eyes are a few pixels at our distance; horns need far fewer triangles.
    dropMeshes: /Eyes/,
    rotationOnly: true,
    length: 2.3,
    strip: null,
    credit: "Zebu Bull by MilySonaManohar (CC BY 4.0), changed",
  },
  acacia: {
    dir: "acacia-tree",
    keep: 0.5,
    texture: 256,
    height: 7,
    strip: null,
    credit: "Acacia tree by evolveduk (CC BY 4.0), changed",
  },
  tree: {
    dir: "realistic-tree",
    // Too heavy for what it adds: the tree pack's trees are a fifth of it.
    skip: true,
    texture: 256,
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

const models = { ...previous.MODEL_FILES };
const sketchfab = join(src, "world/sketchfab");
for (const [name, m] of Object.entries(SKETCHFAB)) {
  const dir = join(sketchfab, m.dir);
  if (m.skip) {
    const old = models[name]?.src;
    if (old) rmSync(join(out, basename(old)), { force: true });
    delete models[name];
    continue;
  }
  if (!existsSync(dir)) continue;
  // Rebuilt from its download: the old file goes.
  const old = models[name]?.src;
  if (old) rmSync(join(out, basename(old)), { force: true });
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
  // Only the clips a scene plays, renamed; the rest dropped.
  if (m.clips) {
    const kept = new Set();
    for (const [clip, pattern] of Object.entries(m.clips)) {
      const a = root.listAnimations().find((x) => pattern.test(x.getName()));
      if (a) {
        a.setName(clip);
        kept.add(a);
      }
    }
    for (const a of root.listAnimations()) if (!kept.has(a)) dropClip(a);
  } else {
    for (const a of root.listAnimations()) dropClip(a);
  }
  if (m.dropMeshes) {
    for (const node of root.listNodes()) {
      const mesh = node.getMesh();
      if (mesh && m.dropMeshes.test(mesh.getName())) node.setMesh(null);
    }
  }
  // A walk needs the bones' turns; their moves and stretches only for the root.
  if (m.rotationOnly) {
    for (const a of root.listAnimations()) {
      for (const ch of a.listChannels()) {
        if (
          ch.getTargetPath() !== "rotation" &&
          !/root|hips|pelvis/i.test(ch.getTargetNode()?.getName() ?? "")
        ) {
          const sampler = ch.getSampler();
          ch.dispose();
          sampler?.getInput()?.dispose();
          sampler?.getOutput()?.dispose();
          sampler?.dispose();
        }
      }
    }
  }
  rgbColours(doc);
  // three.js shades a normal map without stored tangents.
  for (const mesh of root.listMeshes()) {
    for (const prim of mesh.listPrimitives())
      prim.setAttribute("TANGENT", null);
  }
  const base = join(dir, String(found), "..");
  for (const texture of root.listTextures()) {
    const uri = texture.getURI();
    const onDisk = uri ? join(base, decodeURIComponent(uri)) : null;
    const normal = /nor/i.test(texture.getName() + (uri ?? ""));
    const size = normal ? 256 : (m.texture ?? 512);
    if (onDisk && existsSync(onDisk)) {
      texture.setImage(webpOf(onDisk, size, 80)).setMimeType("image/webp");
    } else if (texture.getImage()) {
      // Packed inside the GLB: out to a file, shrunk, back in as WebP.
      const scratch = mkdtempSync(join(tmpdir(), "lesson-tex-"));
      try {
        const ext = texture.getMimeType() === "image/png" ? "png" : "jpg";
        const file = join(scratch, `in.${ext}`);
        writeFileSync(file, texture.getImage());
        texture.setImage(webpOf(file, size, 80)).setMimeType("image/webp");
      } finally {
        rmSync(scratch, { recursive: true, force: true });
      }
    }
    texture.setURI("");
  }
  await doc.transform(
    metalRough(),
    dedup(),
    // A model of many small parts is merged, so it can be simplified whole.
    ...(m.join ? [flatten(), joinMeshes()] : []),
    weld(),
    simplify({
      simplifier: MeshoptSimplifier,
      ratio: m.keep,
      error: m.error ?? (m.join ? 0.02 : 0.002),
    }),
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

// ---- vegetation: one shared file of trees and shrubs (CC BY 4.0) -----------------

/**
 * The trees from deni_spa's "Gravel Rally tree pack" that pass on a Kenyan
 * roadside (summer leaves): a cypress hedge, cypresses and plantation pines
 * as in the highlands, a feathery locust for a roadside shade tree, a fruit
 * tree for a mango, and scrub for the verges. One file, one set of textures
 * shared by all, so every scene's greenery is a single small download.
 */
const TREES = {
  "hedge-cypress": { node: "Hedge cypress (summer)", height: 2.2 },
  pine: { node: "Plantation pine (summer)", height: 13 },
  locust: { node: "Locust (summer)", height: 8 },
  "fruit-tree": { node: "Fruit tree (summer)", height: 6 },
  bush: { node: "Bush (summer)", height: 1.6 },
  scrub: { node: "Scrub (summer)", height: 1.2 },
};
const treePack = join(src, "world/sketchfab/tree-pack");
let vegetation = previous.VEGETATION ?? null;
if (existsSync(join(treePack, "scene.gltf"))) {
  if (vegetation) rmSync(join(out, basename(vegetation.src)), { force: true });
  const doc = await io.read(join(treePack, "scene.gltf"));
  const root = doc.getRoot();
  const wanted = new Map(
    Object.entries(TREES).map(([name, t]) => [t.node, name]),
  );
  const keep = new Set();
  for (const node of root.listNodes()) {
    const base = node.getName().replace(/_\d+$/, "");
    const name = wanted.get(base);
    if (!name) continue;
    // Each tree stands at the origin under its own name.
    node.setName(name).setTranslation([0, 0, 0]);
    keep.add(node);
  }
  // Everything that is not a kept tree, or inside one, goes.
  const inside = (n) => {
    for (let p = n; p; p = p.getParentNode?.()) if (keep.has(p)) return true;
    return false;
  };
  const scene = root.listScenes()[0];
  for (const n of root.listNodes()) {
    if (!inside(n) && !keep.has(n)) n.setMesh(null);
  }
  for (const k of keep) scene.addChild(k);
  for (const tex of root.listTextures()) {
    const uri = tex.getURI();
    const file = uri ? join(treePack, decodeURIComponent(uri)) : null;
    if (!file || !existsSync(file)) continue;
    const leaves = /leaves|needles/i.test(uri);
    const normal = /normal/i.test(uri);
    tex
      .setImage(webpOf(file, normal ? 128 : leaves ? 256 : 128, 80, leaves))
      .setMimeType("image/webp")
      .setURI("");
  }
  // Bark seen from the road does not need a normal map.
  for (const mat of root.listMaterials()) {
    if (/bark/i.test(mat.getName())) mat.setNormalTexture(null);
  }
  rgbColours(doc);
  // Not simplified: leaves are cards (two triangles each), which a
  // simplifier collapses to nothing; the trees are light already.
  await doc.transform(dedup());
  for (const a of root.listAnimations()) dropClip(a);
  const glb = await pack(doc);
  bytes += glb.length;
  vegetation = {
    src: write("vegetation", "glb", glb),
    trees: Object.fromEntries(
      Object.entries(TREES).map(([name, t]) => [name, { height: t.height }]),
    ),
    credit:
      "Gravel Rally tree pack (27 trees, 3 seasons) by deni_spa (CC BY 4.0), changed",
  };
  console.log(`vegetation: ${(glb.length / 1024).toFixed(0)} KB`);
}

// ---- slimming what was built before, when its sources are gone ------------------

/** A built GLB with its textures shrunk (WebP in, WebP out). */
async function slim(src, colour, normal, dropClips = []) {
  const file = join(out, basename(src));
  if (!existsSync(file)) return src;
  const before = readFileSync(file).length;
  const doc = await io.read(file);
  for (const a of doc.getRoot().listAnimations()) {
    if (dropClips.includes(a.getName())) a.dispose();
  }
  if (dropClips.length) await doc.transform(prune());
  const normals = new Set(
    doc
      .getRoot()
      .listMaterials()
      .map((m) => m.getNormalTexture())
      .filter(Boolean),
  );
  for (const tex of doc.getRoot().listTextures()) {
    const image = tex.getImage();
    if (!image) continue;
    const scratch = mkdtempSync(join(tmpdir(), "lesson-slim-"));
    try {
      const mime = tex.getMimeType();
      const png = join(scratch, "in.png");
      if (mime === "image/webp") {
        const webpIn = join(scratch, "in.webp");
        writeFileSync(webpIn, image);
        execFileSync("dwebp", [webpIn, "-o", png], { stdio: "ignore" });
      } else {
        writeFileSync(
          join(scratch, mime === "image/png" ? "in.png" : "in.jpg"),
          image,
        );
        if (mime !== "image/png") {
          execFileSync(
            "sips",
            ["-s", "format", "png", join(scratch, "in.jpg"), "--out", png],
            { stdio: "ignore" },
          );
        }
      }
      const alpha = /opacity/i.test(tex.getName());
      tex
        .setImage(webpOf(png, normals.has(tex) ? normal : colour, 78, alpha))
        .setMimeType("image/webp");
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  }
  const glb = Buffer.from(await io.writeBinary(doc));
  if (glb.length >= before) return src;
  rmSync(file);
  const name = basename(src).replace(/\.[0-9a-f]{10}\.glb$/, "");
  return write(name, "glb", glb);
}

if (!have.person) {
  // Only a child runs in the scenes: the grown-ups' run clip goes.
  for (const [name, p] of Object.entries(people)) {
    const drop = name === "child" ? [] : ["run"];
    // A person is about fifty pixels tall on a phone.
    p.src = await slim(p.src, 384, 128, drop);
    if (drop.length) p.clips = p.clips.filter((c) => !drop.includes(c));
  }
}
if (!have.animal) {
  for (const a of Object.values(animals)) a.src = await slim(a.src, 256, 128);
}

// ---- skies: Poly Haven HDRIs (CC0) --------------------------------------------

// The skies only light the scenes (`<Environment files>`; the sky you see is
// a CSS gradient), and drei prefilters them to a 256 px PMREM, so each 1k
// HDRI is area-averaged down to 256x128 (`shrinkRgbe` in `lib/rgbe.mjs`),
// about 100 KB a sky instead of 1.5 to 1.9 MB.

const SKIES = {
  day: "rural_asphalt_road",
  dusk: "sunset_jhbcentral",
  night: "preller_drive",
};
const skies = have.sky ? {} : { ...previous.SKY_FILES };
const hdri = join(src, "world/polyhaven/hdri");
if (existsSync(hdri)) {
  for (const [light, id] of Object.entries(SKIES)) {
    const buf = shrinkRgbe(readFileSync(join(hdri, `${id}_1k.hdr`)));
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

/** Trees and shrubs for every scene, one shared file (\`name\` is a node). */
export const VEGETATION: {
  src: string;
  trees: Readonly<Record<string, { height: number }>>;
  credit: string;
} | null = ${JSON.stringify(vegetation, null, 2)};

/** Sketchfab picks the owner has downloaded (empty until they are in). */
export const MODEL_FILES: Readonly<
  Record<string, { src: string; height?: number; length?: number; credit: string }>
> = ${JSON.stringify(models, null, 2)};
`,
);
console.log(`Textures: ${(bytes / 1024).toFixed(0)} KB`);

// ---- nothing left behind: a built file no list names goes -----------------------

const listed = readFileSync(gen, "utf8");
for (const file of readdirSync(out)) {
  if (
    /^(tex|person|animal|prop|model|vegetation|sky)-?/.test(file) &&
    !listed.includes(file)
  ) {
    rmSync(join(out, file));
  }
}

// ---- the budget: what a normal phone on mobile data can carry ------------------

/** Most each file may weigh (KB), by kind. The build fails past it. */
const BUDGET_KB = {
  tex: 120,
  person: 320,
  animal: 120,
  prop: 200,
  model: 320,
  vegetation: 600,
  sky: 160,
};
let over = 0;
for (const file of readdirSync(out)) {
  const kind = /^(tex|person|animal|prop|model|vegetation|sky)-?/.exec(
    file,
  )?.[1];
  if (!kind) continue;
  const kb = readFileSync(join(out, file)).length / 1024;
  if (kb > BUDGET_KB[kind]) {
    over += 1;
    console.error(
      `over budget: ${file} ${kb.toFixed(0)} KB > ${BUDGET_KB[kind]} KB`,
    );
  }
}
if (over) process.exit(1);
