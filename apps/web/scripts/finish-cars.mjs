#!/usr/bin/env node
/**
 * The last step of `npm run build:cars`: how each board vehicle's own parts
 * look. `build-real-cars.mjs` sorts a downloaded model's triangles into paint,
 * glass, lamps, wheels and the rest, and keeps the makers' materials; those
 * were made for other renderers and many arrive wrong for ours: lamp lenses
 * opaque black, tyres mid grey, rims flat white, chrome with no colour.
 *
 * This pass sets them right, by rule: per vehicle, per part (`body`, `tail`,
 * `wheel`), per material, and where one material covers unlike things, per
 * triangle by where it sits (`where`, in the car's own metres: x across,
 * y up from the road, z along with the nose at -z; a wheel's are about its
 * axle, so `r` is the distance out from it; `u`, `v` are where it is on the
 * material's picture).
 *
 * It works on the built files in `public/assets/board/cars/`, so it can be
 * run alone, and again: every rule sets its values outright. Two things it
 * cannot give back on a later run, so start from the file in git when a
 * rule that used them changes: a picture taken off (`plain`) and triangles
 * taken off (`DROP`).
 *
 *   node scripts/finish-cars.mjs [car ...]
 *
 * After it changes a model: bump its `?v=` in `packages/board-core/src/cars.ts` and
 * `public/sw.js`, and take the car pictures again (`build:car-thumbs`).
 */
import path from "node:path";
import { fileURLToPath } from "node:url";

import { NodeIO } from "@gltf-transform/core";
import {
  ALL_EXTENSIONS,
  EXTMeshoptCompression,
} from "@gltf-transform/extensions";
import { copyToDocument, prune, unpartition } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";

import { CARS as REAL_CARS } from "./real-cars/index.mjs";
import { DROP } from "./real-cars/looks.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIR = path.join(ROOT, "public", "assets", "board", "cars");

// ---- each car's rules: scripts/real-cars/<car>.mjs ---------------------------

/**
 * [part, material, look, where?, key?]. The first rule that fits a triangle
 * wins. `key` names the copy of a material that a `where` rule splits off.
 */
const CARS = Object.fromEntries(
  Object.entries(REAL_CARS).map(([id, car]) => [id, car.finish ?? []]),
);

/**
 * A vehicle that wears another's wheels takes them from the other's finished
 * file, whole, sized to the tyre radius the vehicle already has, on the axle
 * it already has.
 */
const WHEELS_FROM = Object.fromEntries(
  Object.entries(REAL_CARS)
    .filter(([, car]) => car.build.wheelsFrom)
    .map(([id, car]) => [id, car.build.wheelsFrom]),
);

/**
 * How many times a wheel's pattern repeats in one turn (spokes, slots, the
 * holes of a steel rim), counted off each finished model. The board reads it
 * from the model (`extras.spokes`) to limit how far a wheel turns between two
 * frames: past half a repeat it would look to be going backwards.
 */
const SPOKES = Object.fromEntries(
  Object.entries(REAL_CARS).map(([id, car]) => [id, car.spokes]),
);

// ---- the pass -----------------------------------------------------------------

await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    "meshopt.decoder": MeshoptDecoder,
    "meshopt.encoder": MeshoptEncoder,
  });

const partOf = (name) =>
  /^wheel_/.test(name) ? "wheel" : name === "tail" ? "tail" : name;
/** A material's name as the maker gave it, without this pass's own marks. */
const baseOf = (name) => name.split("@")[0];

function wear(material, look) {
  const [r, g, b, a = 1] = look.color;
  material
    .setBaseColorFactor([r, g, b, a])
    .setMetallicFactor(look.metal)
    .setRoughnessFactor(look.rough)
    .setEmissiveFactor(look.emissive ?? [0, 0, 0])
    .setAlphaMode(a < 1 ? "BLEND" : "OPAQUE");
  // A maker's picture that only darkens the part: off.
  if (look.plain) material.setBaseColorTexture(null);
  // Its own picture glows, so a lamp's detail shows in shade too.
  if (look.glow) material.setEmissiveTexture(material.getBaseColorTexture());
}

async function finish(id) {
  const file = path.join(DIR, `${id}.glb`);
  const doc = await io.read(file);
  const rules = CARS[id];
  const made = new Map();
  /** The copy of a material for one part (and one split of it). */
  const materialFor = (source, part, key, look) => {
    const name = `${baseOf(source.getName())}@${part}${key ? `.${key}` : ""}`;
    let material = made.get(name);
    if (!material) {
      material = source.clone().setName(name);
      wear(material, look);
      made.set(name, material);
    }
    return material;
  };

  /**
   * The mesh of a part made by this pass (`to` in a look), standing exactly
   * where the part its triangles come from stands.
   */
  const partNamed = (beside, name) => {
    const parent = beside.getParentNode();
    let node = parent.listChildren().find((n) => n.getName() === name);
    if (!node) {
      node = doc
        .createNode(name)
        .setTranslation(beside.getTranslation())
        .setRotation(beside.getRotation())
        .setScale(beside.getScale())
        .setMesh(doc.createMesh(name));
      parent.addChild(node);
    }
    return node.getMesh();
  };

  const donorId = WHEELS_FROM[id];
  if (donorId) {
    const donor = await io.read(path.join(DIR, `${donorId}.glb`));
    const wheelOf = (d, name) =>
      d
        .getRoot()
        .listNodes()
        .find((n) => n.getName() === name);
    // One wheel for each side, worn front and rear.
    const sides = ["l", "r"].map((side) => wheelOf(donor, `wheel_f${side}`));
    const copies = copyToDocument(
      doc,
      donor,
      sides.map((n) => n.getMesh()),
    );
    for (const [i, side] of ["l", "r"].entries()) {
      const from = sides[i];
      for (const end of ["f", "r"]) {
        const wheel = wheelOf(doc, `wheel_${end}${side}`);
        const fit = wheel.getExtras().radius / from.getExtras().radius;
        wheel
          .setMesh(copies.get(from.getMesh()))
          .setScale(from.getScale().map((v) => v * fit));
      }
    }
    // The wheels it wore before, and their pictures; then one buffer again,
    // as a .glb must have (the copies came with their own).
    // The paint keeps its UVs though no picture uses them here: the
    // board lays a school's paint over them.
    await doc.transform(prune({ keepAttributes: true }), unpartition());
  }

  let changed = 0;
  for (const node of [...doc.getRoot().listNodes()]) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const part = partOf(node.getName());
    const m = node.getWorldMatrix();
    const [ay, az] = part === "wheel" ? [m[13], m[14]] : [0, 0];
    for (const prim of mesh.listPrimitives()) {
      const source = prim.getMaterial();
      const fits = rules.filter(
        ([p, name]) => p === part && name === baseOf(source.getName()),
      );
      if (!fits.length) continue;
      const at = prim.getAttribute("POSITION");
      const uv = prim.getAttribute("TEXCOORD_0");
      const indices = prim.getIndices();
      const count = indices.getCount();
      const point = (i) => {
        const v = at.getElement(indices.getScalar(i), []);
        const x = m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12];
        const y = m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13];
        const z = m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14];
        return [x, y, z];
      };
      // Each triangle goes to the first rule that fits where it sits.
      const groups = new Map();
      for (let i = 0; i < count; i += 3) {
        const [a, b, c] = [point(i), point(i + 1), point(i + 2)];
        const x = (a[0] + b[0] + c[0]) / 3;
        const y = (a[1] + b[1] + c[1]) / 3;
        const z = (a[2] + b[2] + c[2]) / 3;
        const r = Math.hypot(y - ay, z - az);
        // How wide the triangle itself is, for telling a small part from
        // the big face it lies on.
        const wide = Math.max(a[0], b[0], c[0]) - Math.min(a[0], b[0], c[0]);
        // Where it is on the material's picture, if it has one.
        const [u, v] = uv
          ? [0, 1].map(
              (k) =>
                (uv.getElement(indices.getScalar(i), [])[k] +
                  uv.getElement(indices.getScalar(i + 1), [])[k] +
                  uv.getElement(indices.getScalar(i + 2), [])[k]) /
                3,
            )
          : [0, 0];
        const rule = fits.find(
          ([, , , where]) => !where || where({ x, y, z, r, wide, u, v }),
        );
        const key = rule ? fits.indexOf(rule) : -1;
        if (!groups.has(key)) groups.set(key, []);
        groups
          .get(key)
          .push(
            indices.getScalar(i),
            indices.getScalar(i + 1),
            indices.getScalar(i + 2),
          );
      }
      const Index = indices.getArray().constructor;
      const whole = groups.size === 1;
      let kept = false;
      for (const [key, list] of groups) {
        const rule = fits[key];
        if (rule) changed += list.length / 3;
        // Taken off the car altogether.
        if (rule && rule[2] === DROP) continue;
        const material = rule
          ? materialFor(
              source,
              part,
              rule[4] ?? (rule[3] ? String(key) : ""),
              rule[2],
            )
          : source;
        const to = rule?.[2].to;
        const target = to || kept ? prim.clone() : prim;
        if (to) partNamed(node, to).addPrimitive(target);
        else if (kept) mesh.addPrimitive(target);
        else kept = true;
        target.setMaterial(material);
        if (!whole) {
          target.setIndices(
            doc
              .createAccessor()
              .setType("SCALAR")
              .setBuffer(indices.getBuffer())
              .setArray(new Index(list)),
          );
        }
      }
      if (!kept) mesh.removePrimitive(prim);
    }
  }
  const top = doc
    .getRoot()
    .listNodes()
    .find((n) => n.getExtras().smooth === true);
  top.setExtras({ ...top.getExtras(), spokes: SPOKES[id] });

  // Materials nothing wears any more.
  for (const material of doc.getRoot().listMaterials()) {
    if (!material.listParents().some((p) => p.propertyType === "Primitive")) {
      material.dispose();
    }
  }
  // Packed as the builder packs them (its `meshopt` at "high").
  doc
    .createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  await io.write(file, doc);
  console.log(`${id}: ${changed} triangles set`);
}

const wanted = process.argv.slice(2);
for (const id of wanted.length ? wanted : Object.keys(CARS)) {
  if (!CARS[id]) throw new Error(`No car "${id}".`);
  await finish(id);
}
