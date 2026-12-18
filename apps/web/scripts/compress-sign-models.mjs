/**
 * `npm run build:sign-models`: packs the road signs' 3D models
 * (`public/assets/road-signs/models/*.glb`) with meshopt, in place, names
 * and nodes unchanged. The loader (`app/lib/three/use-model.ts`) already
 * decodes meshopt. A model already packed is left alone, so it is safe to
 * run again after adding one.
 *
 * Positions stay full floats, unquantized: the 3D signs trainer
 * (`components/brand/sign-3d-canvas.tsx`) reads them in the mesh's own space
 * (the post's foot, the sticker's plate, its lettering), which quantizing
 * would move into a scaled node. Normals (and texture coordinates in 0..1)
 * are quantized; everything is reordered and meshopt-compressed. A model
 * that would come out bigger (the tiny bare panels) is kept as it is.
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { Logger, NodeIO } from "@gltf-transform/core";
import {
  ALL_EXTENSIONS,
  EXTMeshoptCompression,
} from "@gltf-transform/extensions";
import { quantize, reorder } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";

const dir = join(import.meta.dirname, "../public/assets/road-signs/models");

await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = new NodeIO()
  .setLogger(new Logger(Logger.Verbosity.ERROR))
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    "meshopt.decoder": MeshoptDecoder,
    "meshopt.encoder": MeshoptEncoder,
  });

/** Whether a GLB already asks for meshopt (its JSON chunk names it). */
function packed(file) {
  const buf = readFileSync(file);
  const json = JSON.parse(
    buf.subarray(20, 20 + buf.readUInt32LE(12)).toString(),
  );
  return (json.extensionsUsed ?? []).includes("EXT_meshopt_compression");
}

let before = 0;
let after = 0;
let done = 0;
for (const name of readdirSync(dir)
  .filter((f) => f.endsWith(".glb"))
  .sort()) {
  const file = join(dir, name);
  const size = statSync(file).size;
  before += size;
  if (packed(file)) {
    after += size;
    continue;
  }
  const doc = await io.read(file);
  await doc.transform(
    reorder({ encoder: MeshoptEncoder, target: "size" }),
    quantize({
      // Not POSITION: see the note at the top.
      pattern: /^(NORMAL|TANGENT|TEXCOORD_\d+|COLOR_\d+)$/,
      quantizeNormal: 8,
    }),
  );
  doc
    .createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  const glb = await io.writeBinary(doc);
  if (glb.length >= size) {
    after += size;
    continue;
  }
  writeFileSync(file, glb);
  after += glb.length;
  done += 1;
}
const kb = (n) => `${(n / 1024).toFixed(0)} KB`;
console.log(`Sign models: ${done} packed, ${kb(before)} -> ${kb(after)}`);
