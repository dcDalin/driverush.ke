#!/usr/bin/env node
/**
 * The last step of `npm run build:cars`: a light copy of each finished board
 * vehicle, for phones (the board's low tier, `simple`). The full car keeps
 * up to 40,000 triangles and 1024 px pictures so it looks like a real car
 * close up (owner, 2026-12-21: "not low poly ... while not sacrificing
 * performance"); the light copy is the same car thinned towards 12,000
 * triangles with 512 px pictures. A car made of many small hard-edged
 * pieces stops sooner (the X-Trail at about 22,000): either way a phone
 * draws no more than the 20,000 or so of the cars before 2026-12-21.
 *
 * It is made from the finished file (`public/assets/board/cars/<car>.glb`),
 * so it keeps everything the later steps added: the wrap's UVs (a school's
 * paint fits it as it fits the full car), the finished looks, the wheels'
 * radii and spokes, and where the roof board stands.
 *
 *   node scripts/build-car-lite.mjs [car ...]
 *
 * Writes `public/assets/board/cars/<car>-lite.glb`. After it changes one:
 * bump its `lite` `?v=` in `packages/board-core/src/cars.ts` and `public/sw.js`.
 */
import { statSync } from "node:fs";
import path from "node:path";

import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import {
  dequantize,
  meshopt,
  prune,
  quantize,
  simplifyPrimitive,
  textureCompress,
  weld,
} from "@gltf-transform/functions";
import {
  MeshoptDecoder,
  MeshoptEncoder,
  MeshoptSimplifier,
} from "meshoptimizer";
import sharp from "sharp";

import { CARS } from "./real-cars/index.mjs";

const DIR = path.join(process.cwd(), "public", "assets", "board", "cars");
/** What the thinning aims at; hard edges and small pieces stop it sooner. */
const TRIANGLES = 12000;
/** The most a light copy keeps: about what each car had before 2026-12-21. */
const MOST = 22000;
/**
 * Cars whose paint is not thinned: its panels are back to back with the
 * bodywork's inner skin (the Hilux), and thinning tears holes in it. Its
 * light copy is then barely lighter (about 38,000 triangles, 404 kB): a
 * lighter pickup needs another model.
 */
const PAINT_WHOLE = new Set(["pickup"]);
const TEXTURE_SIZE = 512;
/** The most a light copy may weigh. */
const BUDGET_KB = 450;

await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    "meshopt.decoder": MeshoptDecoder,
    "meshopt.encoder": MeshoptEncoder,
  });

const triangles = (doc) =>
  doc
    .getRoot()
    .listMeshes()
    .flatMap((mesh) => mesh.listPrimitives())
    .reduce((sum, prim) => {
      const indices = prim.getIndices();
      const count = indices
        ? indices.getCount()
        : prim.getAttribute("POSITION").getCount();
      return sum + count / 3;
    }, 0);

async function lite(id) {
  const doc = await io.read(path.join(DIR, `${id}.glb`));
  // Thinned in metres, not in the packed integers the full file keeps.
  await doc.transform(dequantize(), weld());
  const before = triangles(doc);
  // A car already no heavier than the cars before 2026-12-21 is left whole.
  if (before > MOST) {
    const ratio = TRIANGLES / before;
    for (const mesh of doc.getRoot().listMeshes()) {
      const name = mesh.getName();
      if (name === "paint" && PAINT_WHOLE.has(id)) continue;
      // The paint carries a school's lettering and the wheels must stay
      // round: both keep more of their shape than the rest.
      const keep = name === "paint" || /^wheel_/.test(name) ? 1.4 : 1;
      const own = Math.min(1, ratio * keep);
      if (own >= 1) continue;
      for (const prim of mesh.listPrimitives()) {
        // A loose limit (a share of the part's size): the ratio decides
        // how far it goes. A car of many small pieces stops sooner.
        simplifyPrimitive(prim, {
          simplifier: MeshoptSimplifier,
          ratio: own,
          error: 0.05,
        });
      }
    }
  }
  const after = triangles(doc);
  await doc.transform(
    prune(),
    textureCompress({
      encoder: sharp,
      targetFormat: "webp",
      resize: [TEXTURE_SIZE, TEXTURE_SIZE],
      quality: 78,
    }),
    quantize({
      quantizePosition: 14,
      quantizeNormal: 10,
      quantizeTexcoord: 12,
    }),
    meshopt({ encoder: MeshoptEncoder, level: "high" }),
  );
  const out = path.join(DIR, `${id}-lite.glb`);
  await io.write(out, doc);
  const kb = statSync(out).size / 1024;
  console.log(
    `${id}-lite: ${Math.round(before)} -> ${Math.round(after)} triangles, ${Math.round(kb)} kB`,
  );
  if (kb > BUDGET_KB) {
    throw new Error(`${id}-lite: ${Math.round(kb)} kB is over ${BUDGET_KB} kB`);
  }
}

const wanted = process.argv.slice(2);
for (const id of wanted.length ? wanted : Object.keys(CARS)) {
  if (!CARS[id]) throw new Error(`No car "${id}".`);
  await lite(id);
}
