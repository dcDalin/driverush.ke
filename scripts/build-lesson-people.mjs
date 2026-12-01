#!/usr/bin/env node
/**
 * The theory scenes' people: Quaternius' realistic characters (CC0, from
 * Poly Pizza; `docs/asset-rights.md`), made ready for the lessons.
 *
 * Each model comes with some thirty animations (guns, swords, punches);
 * a lesson needs two. This keeps the walk and a relaxed stand, renamed
 * `walk` and `idle` (the names the scenes ask for, as Kenney's had),
 * gives the skin and hair the tones of the people on a Kenyan street,
 * drops everything no longer used, and packs it the way the board's cars
 * are packed (quantized, meshopt), so each is a fraction of its download.
 *
 * In:  `~/Downloads/lesson-assets/quaternius-people/<file>.glb`
 *      (or `LESSON_ASSETS`)
 * Out: `~/Downloads/lesson-assets/quaternius-people/built/<name>.glb`,
 *      which `build-lesson-models.mjs` (3D) and `build-lesson-iso.mjs`
 *      (pictures) take from there, as the `quaternius` kit.
 *
 *   npm run build:lesson-people
 */
import { mkdirSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { NodeIO } from "@gltf-transform/core";
import {
  EXTMeshoptCompression,
  KHRMeshQuantization,
} from "@gltf-transform/extensions";
import {
  meshopt,
  prune,
  quantize,
  resample,
  weld,
} from "@gltf-transform/functions";
import { MeshoptEncoder } from "meshoptimizer";

const DIR = path.join(
  process.env.LESSON_ASSETS ??
    path.join(os.homedir(), "Downloads", "lesson-assets"),
  "quaternius-people",
);
const OUT = path.join(DIR, "built");

/** sRGB hex to the linear factors glTF keeps colours in. */
function linear(hex) {
  const n = Number.parseInt(hex.slice(1), 16);
  return [16, 8, 0].map((shift) => {
    const c = ((n >> shift) & 255) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
}

/**
 * Who is who: the model, the two clips kept, and the colours given.
 * Materials are matched by name.
 */
const PEOPLE = [
  {
    // A woman in a white top and trousers.
    name: "woman",
    file: "woman-a.glb",
    colours: {
      Skin: "#6a432a",
      Hair_Blond: "#1b1410",
      Hair_Brown: "#140f0c",
    },
  },
  {
    // A woman in a green dress.
    name: "woman-dress",
    file: "woman-c.glb",
    colours: { Skin: "#5a3824", Red: "#2a1410", Gold: "#3b2418" },
  },
  {
    // A man in a T-shirt and jeans.
    name: "man",
    file: "casual.glb",
    colours: { Skin: "#5e3c26", Skin_Darker: "#4c2f1d", Hair: "#120d0a" },
  },
  {
    // A teenager in a hoodie and shorts: the child, drawn smaller.
    name: "teen",
    file: "hoodie.glb",
    colours: { Skin: "#6e462c", Hair: "#120d0a" },
  },
];

const CLIPS = { walk: /\|Walk$/, idle: /\|Idle_Neutral$/ };

await MeshoptEncoder.ready;
const io = new NodeIO()
  .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
  .registerDependencies({ "meshopt.encoder": MeshoptEncoder });

mkdirSync(OUT, { recursive: true });
for (const person of PEOPLE) {
  const from = path.join(DIR, person.file);
  const doc = await io.read(from);
  const root = doc.getRoot();

  // The two clips, under the names the scenes use; the rest go.
  const kept = new Set();
  for (const [name, pattern] of Object.entries(CLIPS)) {
    const clip = root.listAnimations().find((a) => pattern.test(a.getName()));
    if (!clip) throw new Error(`${person.file}: no clip like ${pattern}`);
    clip.setName(name);
    kept.add(clip);
  }
  for (const clip of root.listAnimations()) {
    if (kept.has(clip)) continue;
    // Its parts too: a sampler left behind keeps its keyframes in the file.
    for (const channel of clip.listChannels()) channel.dispose();
    for (const sampler of clip.listSamplers()) {
      sampler.getInput()?.dispose();
      sampler.getOutput()?.dispose();
      sampler.dispose();
    }
    clip.dispose();
  }

  for (const material of root.listMaterials()) {
    const hex = person.colours[material.getName()];
    if (hex) material.setBaseColorFactor([...linear(hex), 1]);
  }

  // Plain colours, no pictures: the texture coordinates are not needed.
  for (const mesh of root.listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      for (const semantic of prim.listSemantics()) {
        if (semantic.startsWith("TEXCOORD")) prim.setAttribute(semantic, null);
      }
    }
  }

  await doc.transform(
    prune(),
    resample(),
    weld(),
    quantize({
      quantizePosition: 14,
      quantizeNormal: 8,
      quantizeWeight: 8,
    }),
    // What the steps above replaced, gone too.
    prune(),
    meshopt({ encoder: MeshoptEncoder, level: "high" }),
  );
  const file = path.join(OUT, `${person.name}.glb`);
  await io.write(file, doc);
  const kb = (n) => `${(n / 1024).toFixed(0)} KB`;
  console.log(
    `${person.name}: ${kb(statSync(from).size)} -> ${kb(statSync(file).size)}`,
  );
}
