/**
 * Builds the car's cabin for theory chapter 5, "In the driver's seat"
 * (docs/3d.md, Cabin): the dashboard, seats, pedals, stalks and the rest a
 * learner sees and works from the driver's seat, out of a downloaded model
 * (who made it, and its licence: docs/asset-rights.md).
 *
 * The source is the "2014 Toyota Corolla E180 EU (with interior)" by Armored
 * Wave (CC BY 4.0), a left-hand-drive CVT automatic, the board's saloon.
 * Kenya drives on the left, so the cabin is turned over across the car into
 * a right-hand-drive one. What must not be turned over is slid across
 * instead: the pedals (brake left of the accelerator in every car), the
 * steering wheel and the dials (their numbers and badge read as made).
 * Lettering on what was turned over is put right in the pictures
 * themselves (`unmirrorLabels`). The stalks are turned over with the rest,
 * which leaves the indicators on the right, as on the Japanese cars most
 * Kenyans drive. A manual's lever and clutch are not in the source: the
 * app draws them (`app/components/lesson/cabin/made-parts.tsx`).
 *
 * Written to public/assets/lesson/cabin/ as cabin.<hash>.glb (high tier)
 * and cabin-low.<hash>.glb (low tier), and their names to
 * app/lib/lesson/cabin/cabin-files.gen.ts. Frame: metres, nose down -z,
 * y up, the ground at y = 0, the car's middle at x = z = 0, the driver on
 * +x.
 *
 * Each GLB holds (a part that moves is a bare node at its pivot, with its
 * shape in a `<name>_shape` node under it; `quantize` moves a mesh's own
 * node, never a bare one):
 *   cabin           everything that stays still, one primitive a material
 *   glass           the windows, a light tint
 *   wheel           the steering wheel: node at the hub, z along the column
 *                   toward the driver
 *   pedal_brake, pedal_accel   node at the pedal's hinge, x across the car
 *   stalk_indicator, stalk_wiper   node where the stalk meets the column
 *   selector        the CVT's gear selector, node at its foot
 *   handbrake       the handbrake lever, node at the back of it
 *   seat            the driver's seat, node at the middle of its runners;
 *                   seat_back under it (node at the recline), headrest
 *                   under that
 *   belt            the driver's belt as it hangs on the pillar
 *   needle, revs    the speedometer's and rev counter's needles, node on
 *                   the pin, z out of the dial
 *   cluster         the dials' faces and the screen between them
 *   mirror_rear, mirror_left, mirror_right   the mirrors' glass, node
 *                   mid-glass, z the way the glass faces
 *   anchor_clutch, anchor_gate   bare nodes where the parts made in code go
 * and on the root's `extras`: `eye` (the driver's eyes), `gate` (the gate
 * plate's width and depth), `dial` and `revs` (how the needles read).
 *
 * The download is not in the repository:
 *   ~/Downloads/cabin/corolla-e180/scene.gltf   (or CABIN_ASSETS=<dir>)
 *
 * Run:   node scripts/build-cockpit.mjs            build both tiers
 *        node scripts/build-cockpit.mjs --inspect  list the source's parts
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";

import { Document, NodeIO } from "@gltf-transform/core";
import {
  ALL_EXTENSIONS,
  EXTTextureWebP,
  KHRMaterialsEmissiveStrength,
  KHRMaterialsSpecular,
  KHRTextureTransform,
} from "@gltf-transform/extensions";
import {
  meshopt,
  prune,
  quantize,
  simplifyPrimitive,
  weldPrimitive,
} from "@gltf-transform/functions";
import {
  MeshoptDecoder,
  MeshoptEncoder,
  MeshoptSimplifier,
} from "meshoptimizer";
import sharp from "sharp";
import * as THREE from "three";
import { MeshBVH } from "three-mesh-bvh";

const ROOT = process.cwd();
const OUT = path.join(ROOT, "public", "assets", "lesson", "cabin");
const GEN = path.join(
  ROOT,
  "app",
  "lib",
  "lesson",
  "cabin",
  "cabin-files.gen.ts",
);
const FROM =
  process.env.CABIN_ASSETS ??
  path.join(os.homedir(), "Downloads", "cabin", "corolla-e180");
const INSPECT = process.argv.includes("--inspect");

/**
 * Each tier's most weight once built, and how fine it is drawn. The file
 * is the whole car (the learner steps out to see its lamps), cabin and
 * outside both.
 */
const TIERS = {
  high: { file: "cabin", budgetKb: 1800, texture: 1024, detail: 1 },
  low: { file: "cabin-low", budgetKb: 850, texture: 512, detail: 0.6 },
};
/** Pictures with small print the learner reads (the dials, the switches). */
const SHARP = {
  M_dashboard: 2,
  "M_dashboard.001": 2,
  // Seen only from outside, a few metres off.
  tyre_side: 0.25,
  "Material.011": 0.25,
};
/**
 * Bumps (normal maps) are what a cabin's grain and stitching are made of,
 * and they weigh the most: full size only where the eye lands (the seats,
 * the door leather, the wheel, the dash), half elsewhere, a quarter on the
 * pedals' pads.
 */
/**
 * Lifts for the darkest colour pictures (`sharp.linear(a, b)`: a·x + b):
 * the source's black plastic averages 8 of 255, which no light can show
 * grain on; real black car plastic sits near 45. White print stays white.
 */
const LIFT = {
  dark_plastic_grainy: [1.6, 32],
  M_dashboard: [0.88, 30],
  M_Steering_wheel: [0.9, 26],
  leather: [0.9, 22],
};
/**
 * The source's own materials are thin (its leather is nearly one flat
 * colour), so the big surfaces wear photographed materials instead:
 * ambientCG's (CC0), from `~/Downloads/cabin/materials/<id>/`, on the
 * source's own UVs. `repeat` scales the UVs (the seats' repeat every 50 cm,
 * too coarse for a weave), `tint` darkens the colour, `lift` is
 * `sharp.linear` on it, `colour` and `bumps` the colour's and normal map's
 * share of the tier's size (a fine weave is noise to a compressor).
 */
const MATERIALS = path.join(os.homedir(), "Downloads", "cabin", "materials");
const SWAP = {
  dark_plastic_grainy: {
    id: "Plastic012A",
    repeat: 0.8,
    tint: 0.72,
    bumps: 0.5,
  },
  leather: { id: "Leather026", lift: [1, 12], bumps: 0.5 },
  seat_fabric: {
    id: "Fabric030",
    repeat: 2,
    tint: 0.6,
    colour: 0.5,
    bumps: 0.5,
  },
  fabric_high: {
    id: "Fabric034",
    repeat: 3,
    tint: 0.78,
    colour: 0.5,
    bumps: 0.25,
  },
};
const BUMPS = {
  tyre_side: 0.25,
  "Material.011": 0.25,
  seat_fabric: 1,
  leather: 1,
  M_dashboard: 1,
  speaker: 0.25,
};
/**
 * Finishes put right from the seat's distance: the trim's "chrome" is a
 * perfect mirror in the source, which reads as fake; a Corolla's is satin.
 * The mirrors' glass reflects (until the app gives them a live view).
 */
const FINISH = {
  main_paint: { roughness: 0.3 },
  miror: { metallic: 1, roughness: 0.02, colour: [0.92, 0.93, 0.95, 1] },
};

/**
 * What becomes of each part of the source. A part is "<node>|<material>";
 * a triangle goes to the first rule whose pattern fits its part and whose
 * test, if any, fits the triangle's middle (in the source's own frame:
 * metres, y up, nose toward +z, the driver on +x).
 */
const RULES = [
  // Never seen from the seat.
  [/^Cube\.00/, "drop"],
  [/_invisible_dark_/, "drop"],
  // Outside (the learner can step out and walk round): the wheels, and
  // each lamp its own part, so the app can light it.
  [/^corolla_e180_wheels_/, "wheels"],
  [/^corolla_e180_frontlights_Material\.014_/, "lamp_indicator"],
  [/^corolla_e180_frontlights_/, "lamp_head"],
  [/^corolla_e180_body_Material\.005_/, "lamp_tail"],
  [/^corolla_e180_body_Material\.003_/, "lamp_reverse"],
  [/^corolla_e180_body_klosz_/, "lamp_repeater"],
  // The bodywork's paint, which takes a school's livery (the board's wrap).
  [/^corolla_e180_body_main_paint\.001_/, "paint"],
  // The footrest left of the clutch in a left-hand-drive car, which
  // turning over would leave by the door; a right-hand-drive car's clutch
  // is on the left instead.
  [/^corolla_e180_interior1_plastic1_/, "drop"],
  // What the learner works. The maker's badge on the hub stays, as on the
  // board's cabin (owner, 2026-11-27: "car logos and everything").
  [/^corolla_e180_steering_wheel_/, "wheel"],
  [/^corolla_e180_dashboard_(plastic1|speaker)_/, "pedals"],
  // The CVT's selector, standing in front of its gate.
  [
    /^corolla_e180_dashboard_(dark_plastic_grainy|main_paint)_/,
    "selector",
    ([x, y, z]) =>
      x > -0.035 && x < 0.025 && y > 0.555 && y < 0.66 && z > 0.57 && z < 0.64,
  ],
  // The handbrake lying down beside the console, and its base, which
  // `build` tells apart by height.
  [
    /^corolla_e180_interior_front_dark_plastic_grainy_/,
    "handbrake_zone",
    ([x, y, z]) =>
      x > 0.025 && x < 0.095 && y > 0.48 && y < 0.58 && z > 0.11 && z < 0.47,
  ],
  // The stalks either side of the column.
  [
    /^corolla_e180_(dashboard\.001_M_dashboard|dashboard_dark_plastic_grainy)_/,
    "stalks",
    ([x, y, z]) =>
      ((x > 0.15 && x < 0.305) || (x > 0.415 && x < 0.565)) &&
      y > 0.81 &&
      y < 0.885 &&
      z > 0.6 &&
      z < 0.67,
  ],
  // The dials: the rev counter's needle (at rest a little over 1), the
  // speedometer's (at rest on 0), and their faces with the fuel and heat
  // needles, which stay put.
  [/^corolla_e180_dashboard\.002_Material\.016_/, "revs"],
  [
    /^corolla_e180_dashboard_Material\.016_/,
    "needle",
    ([x, y]) => x > 0.266 && y > 0.86,
  ],
  [/^corolla_e180_dashboard(\.002)?_Material\.016_/, "face"],
  [/^corolla_e180_dashboard\.002_/, "face"],
  [
    /^corolla_e180_dashboard_M_dashboard\.001_/,
    "dial_speedo",
    ([x]) => x < 0.33,
  ],
  [/^corolla_e180_dashboard_M_dashboard\.001_/, "dial_revs"],
  [/^corolla_e180_dashboard_smal_screen_/, "face"],
  // The mirrors' glass.
  [/^corolla_e180_interior1_miror_/, "mirror_rear"],
  [/^corolla_e180_body_miror_/, "mirror_glass"],
  // The driver's seat and belt.
  [
    /^corolla_e180_furniture_(seat_fabric|dark_plastic_grainy|leather)_/,
    "seat",
    ([x, , z]) => x > 0.1 && z > -0.55,
  ],
  [
    /^corolla_e180_interior1_belts_/,
    "belt",
    ([x, , z]) => x > 0.35 && z > -0.55,
  ],
  // `CABIN_PROBE=1`: every piece about the console its own node, to find
  // the gear lever and handbrake by eye on /tools/cabin (`?tint=probe_3`).
  ...(process.env.CABIN_PROBE
    ? [
        [
          /^corolla_e180_(interior_front|furniture|dashboard\.001)_/,
          "probe",
          ([x, y, z]) =>
            Math.abs(x) < 0.2 && y > 0.35 && y < 0.85 && z > -0.45 && z < 0.65,
        ],
      ]
    : []),
  // The windows.
  [/^corolla_e180_windows_/, "glass"],
  // Everything else inside, and the bonnet and pillars through the glass.
  [
    /^corolla_e180_(interior1|interior_front|furniture|dashboard|body)/,
    "cabin",
  ],
  [/./, "drop"],
];

/** A part's share of its triangles on the high tier: all of them. */
const KEEP = [[/./, 1]];

/** Parts the source's author made out of proportion, put right. */
const ADJUST = [
  {
    // The two thumbwheels between the centre vents stand as tall as the
    // vents and well proud of them. On the car they are small, with only
    // a rim showing.
    what: "centre vent thumbwheels",
    part: /^corolla_e180_interior_front_dark_plastic_grainy_/,
    box: [
      [-0.076, 0.889, 0.698],
      [-0.03, 0.948, 0.727],
    ],
    scale: 0.58,
    move: [0, 0, 0.013],
  },
];

/** Which pictures carry lettering to put right after the turn over. */
const LETTERED = new Set(["M_dashboard"]);

// ---- reading ---------------------------------------------------------------

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    "meshopt.decoder": MeshoptDecoder,
    "meshopt.encoder": MeshoptEncoder,
  });

function sourceFile() {
  if (!existsSync(FROM))
    throw new Error(`Missing ${FROM}: download the model first`);
  const found = readdirSync(FROM).filter((n) => /\.(glb|gltf)$/.test(n));
  if (found.length !== 1)
    throw new Error(
      `${FROM}: expected one .glb or .gltf, found ${found.length}`,
    );
  return path.join(FROM, found[0]);
}

const multiply = (m, [x, y, z]) => [
  m[0] * x + m[4] * y + m[8] * z + m[12],
  m[1] * x + m[5] * y + m[9] * z + m[13],
  m[2] * x + m[6] * y + m[10] * z + m[14],
];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const normalize = (v) => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const round = (v, d = 3) => v.map((x) => Number(x.toFixed(d)));

/**
 * Every triangle of the model, by part ("<node>|<material>"), in the
 * scene's frame, with the model's own normals and UVs.
 */
async function readParts(file) {
  const doc = await io.read(file);
  const parts = [];
  for (const scene of doc.getRoot().listScenes()) {
    scene.traverse((node) => {
      const mesh = node.getMesh();
      if (!mesh) return;
      const m = node.getWorldMatrix();
      const flip =
        m[0] * (m[5] * m[10] - m[6] * m[9]) -
          m[4] * (m[1] * m[10] - m[2] * m[9]) +
          m[8] * (m[1] * m[6] - m[2] * m[5]) <
        0;
      // Normals go through the matrix's inverse transpose; the source is
      // only turned and scaled, so its turn alone will do once normalised,
      // but an uneven scale is allowed for.
      const nm = normalMatrix(m);
      for (const prim of mesh.listPrimitives()) {
        if (prim.getMode() !== 4) continue;
        const pos = prim.getAttribute("POSITION");
        if (!pos) continue;
        const uv = prim.getAttribute("TEXCOORD_0");
        const nor = prim.getAttribute("NORMAL");
        const idx = prim.getIndices();
        const count = idx ? idx.getCount() : pos.getCount();
        const positions = [];
        const uvs = [];
        const normals = [];
        const p = [];
        for (let k = 0; k < count; k += 3) {
          for (const o of flip ? [0, 2, 1] : [0, 1, 2]) {
            const v = idx ? idx.getScalar(k + o) : k + o;
            positions.push(multiply(m, pos.getElement(v, p)));
            if (uv) uvs.push(uv.getElement(v, []));
            if (nor) {
              const [x, y, z] = nor.getElement(v, p);
              normals.push(
                normalize([
                  nm[0] * x + nm[3] * y + nm[6] * z,
                  nm[1] * x + nm[4] * y + nm[7] * z,
                  nm[2] * x + nm[5] * y + nm[8] * z,
                ]),
              );
            }
          }
        }
        parts.push({
          node: node.getName(),
          name: `${node.getName()}|${prim.getMaterial()?.getName() ?? ""}`,
          material: prim.getMaterial(),
          positions,
          uvs: uv ? uvs : null,
          normals: nor ? normals : null,
        });
      }
    });
  }
  return { doc, parts };
}

/** The inverse transpose of a matrix's 3x3, column-major. */
function normalMatrix(m) {
  const [a, b, c, d, e, f, g, h, i] = [
    m[0],
    m[1],
    m[2],
    m[4],
    m[5],
    m[6],
    m[8],
    m[9],
    m[10],
  ];
  const A = e * i - f * h;
  const B = -(d * i - f * g);
  const C = d * h - e * g;
  const det = a * A + b * B + c * C || 1;
  // inverse (column-major) transposed = cofactors / det, laid out so the
  // caller's nm[0..8] read as columns.
  return [
    A / det,
    B / det,
    C / det,
    -(b * i - c * h) / det,
    (a * i - c * g) / det,
    -(a * h - b * g) / det,
    (b * f - c * e) / det,
    -(a * f - c * d) / det,
    (a * e - b * d) / det,
  ];
}

function boxOf(points) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const p of points) {
    for (let k = 0; k < 3; k++) {
      if (p[k] < min[k]) min[k] = p[k];
      if (p[k] > max[k]) max[k] = p[k];
    }
  }
  return {
    min,
    max,
    size: max.map((v, k) => v - min[k]),
    mid: max.map((v, k) => (v + min[k]) / 2),
  };
}

/** Cuts a part up by the rules (see `RULES`). */
function splitPart(part) {
  const out = new Map();
  for (let i = 0; i < part.positions.length; i += 3) {
    const [a, b, c] = [
      part.positions[i],
      part.positions[i + 1],
      part.positions[i + 2],
    ];
    const mid = [0, 1, 2].map((k) => (a[k] + b[k] + c[k]) / 3);
    const rule = RULES.find(
      ([pattern, , where]) => pattern.test(part.name) && (!where || where(mid)),
    );
    const as = rule ? rule[1] : "drop";
    const list = out.get(as) ?? [];
    list.push(i);
    out.set(as, list);
  }
  return [...out.entries()].map(([as, starts]) => pick(part, starts, as));
}

/** The triangles of a part that start at `starts`, as a part of their own. */
function pick(part, starts, as = part.as) {
  return {
    ...part,
    as,
    positions: starts.flatMap((i) => part.positions.slice(i, i + 3)),
    uvs: part.uvs && starts.flatMap((i) => part.uvs.slice(i, i + 3)),
    normals:
      part.normals && starts.flatMap((i) => part.normals.slice(i, i + 3)),
    shade: part.shade && starts.flatMap((i) => part.shade.slice(i, i + 3)),
  };
}

/**
 * A part's separate pieces: the triangles that touch one another, as lists
 * of where each triangle starts.
 */
function pieces(positions) {
  const parent = positions.map((_, i) => i);
  const find = (a) => {
    while (parent[a] !== a) a = parent[a] = parent[parent[a]];
    return a;
  };
  const seen = new Map();
  positions.forEach((p, i) => {
    const key = p.map((v) => v.toFixed(4)).join(",");
    if (seen.has(key)) parent[find(i)] = find(seen.get(key));
    else seen.set(key, i);
    if (i % 3) parent[find(i)] = find(i - 1);
  });
  const out = new Map();
  for (let i = 0; i < positions.length; i += 3) {
    const root = find(i);
    const list = out.get(root) ?? [];
    list.push(i);
    out.set(root, list);
  }
  return [...out.values()];
}

// ---- shapes and pictures (from build-cabins.mjs, 2026-11-28) ---------------

/** The flat a set of points lies nearest to: its middle and the way it faces. */
function planeOf(points) {
  const mid = [0, 1, 2].map(
    (k) => points.reduce((s, p) => s + p[k], 0) / points.length,
  );
  // The covariance's smallest axis, by power iteration on its inverse's
  // stand-in: take the two widest ways out, and what is left is the normal.
  const cov = [0, 1, 2].map((r) =>
    [0, 1, 2].map((c) =>
      points.reduce((s, p) => s + (p[r] - mid[r]) * (p[c] - mid[c]), 0),
    ),
  );
  const times = (v) => cov.map((row) => dot(row, v));
  const widest = (start, without) => {
    let v = start;
    for (let i = 0; i < 80; i++) {
      v = times(v);
      for (const w of without) {
        const d = dot(v, w);
        v = sub(v, [w[0] * d, w[1] * d, w[2] * d]);
      }
      v = normalize(v);
    }
    return v;
  };
  const first = widest([1, 0.3, 0.2], []);
  const second = widest([0.2, 1, 0.3], [first]);
  return { mid, normal: normalize(cross(first, second)) };
}

/** The turn that stands a node's z axis along `axis`, as a quaternion. */
function facing(axis) {
  const z = normalize(axis);
  const x = normalize(cross([0, 1, 0], z));
  const y = cross(z, x);
  // Rotation matrix with columns x, y, z.
  const m = [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
  const trace = m[0] + m[4] + m[8];
  let q;
  if (trace > 0) {
    const s = Math.sqrt(trace + 1) * 2;
    q = [(m[7] - m[5]) / s, (m[2] - m[6]) / s, (m[3] - m[1]) / s, s / 4];
  } else if (m[0] > m[4] && m[0] > m[8]) {
    const s = Math.sqrt(1 + m[0] - m[4] - m[8]) * 2;
    q = [s / 4, (m[1] + m[3]) / s, (m[2] + m[6]) / s, (m[7] - m[5]) / s];
  } else if (m[4] > m[8]) {
    const s = Math.sqrt(1 + m[4] - m[0] - m[8]) * 2;
    q = [(m[1] + m[3]) / s, s / 4, (m[5] + m[7]) / s, (m[2] - m[6]) / s];
  } else {
    const s = Math.sqrt(1 + m[8] - m[0] - m[4]) * 2;
    q = [(m[2] + m[6]) / s, (m[5] + m[7]) / s, s / 4, (m[3] - m[1]) / s];
  }
  /** A point of the car, as the node sees it. */
  const local = (p, origin) => {
    const d = sub(p, origin);
    return [dot(d, x), dot(d, y), dot(d, z)];
  };
  /** A direction of the car, as the node sees it. */
  const turned = (n) => [dot(n, x), dot(n, y), dot(n, z)];
  return { q, local, turned };
}

/**
 * A lettered part is turned over across the car with everything else, which
 * leaves its lettering reading backwards. This puts each label right in the
 * picture: every patch of lettering (a word, a symbol, a row of them) is
 * turned over in place, about its own middle, along whichever way across
 * the picture is across the car there. The layout is the mirrored car's;
 * the words read as they did.
 */
async function unmirrorLabels(imageBytes, inked) {
  const { data, info } = await sharp(imageBytes)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const W = info.width;
  const H = info.height;
  const before = Buffer.from(data);
  // Lettering is bright, printed on dark trim: a patch is ink where it is
  // bright and something beside it is dark. (Light leather is bright too,
  // but has no dark beside it but at its edges, and an edge makes a long
  // patch, passed over below.)
  const CELL = 8;
  const cw = Math.ceil(W / CELL);
  const ch = Math.ceil(H / CELL);
  const ink = new Uint8Array(cw * ch);
  const bright = new Uint8Array(cw * ch);
  const dark = new Uint8Array(cw * ch);
  const isBright = (i) => Math.max(data[i], data[i + 1], data[i + 2]) > 170;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const top = Math.max(data[i], data[i + 1], data[i + 2]);
      const cell = ((y / CELL) | 0) * cw + ((x / CELL) | 0);
      if (top > 170) bright[cell] = 1;
      else if (top < 50) dark[cell] = 1;
    }
  }
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      if (!bright[y * cw + x]) continue;
      for (let dy = -1; dy <= 1 && !ink[y * cw + x]; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx >= 0 && yy >= 0 && xx < cw && yy < ch && dark[yy * cw + xx]) {
            ink[y * cw + x] = 1;
            break;
          }
        }
      }
    }
  }
  // Letters of a word, and the lines of a label, run together.
  const REACH = Math.round((30 * W) / 4096 / CELL) || 1;
  const wide = new Uint8Array(cw * ch);
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      if (!ink[y * cw + x]) continue;
      for (let dy = -REACH; dy <= REACH; dy++) {
        for (let dx = -REACH; dx <= REACH; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx >= 0 && yy >= 0 && xx < cw && yy < ch) wide[yy * cw + xx] = 1;
        }
      }
    }
  }
  const label = new Int32Array(cw * ch).fill(-1);
  const boxes = [];
  for (let start = 0; start < wide.length; start++) {
    if (!wide[start] || label[start] >= 0) continue;
    const id = boxes.length;
    const box = { x0: cw, y0: ch, x1: 0, y1: 0 };
    const stack = [start];
    label[start] = id;
    while (stack.length) {
      const at = stack.pop();
      const x = at % cw;
      const y = (at / cw) | 0;
      // Its box goes by the ink, not by the reach round it.
      if (ink[at]) {
        box.x0 = Math.min(box.x0, x);
        box.y0 = Math.min(box.y0, y);
        box.x1 = Math.max(box.x1, x);
        box.y1 = Math.max(box.y1, y);
      }
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const xx = x + dx;
        const yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= cw || yy >= ch) continue;
        const next = yy * cw + xx;
        if (wide[next] && label[next] < 0) {
          label[next] = id;
          stack.push(next);
        }
      }
    }
    boxes.push(box);
  }
  // Which way across the picture is across the car, at a point of it.
  const acrossAt = (px, py) => {
    const u = px / W;
    const v = py / H;
    for (const { uv, x } of inked) {
      const [[u0, v0], [u1, v1], [u2, v2]] = uv;
      const det = (u1 - u0) * (v2 - v0) - (u2 - u0) * (v1 - v0);
      if (Math.abs(det) < 1e-12) continue;
      const a = ((u - u0) * (v2 - v0) - (u2 - u0) * (v - v0)) / det;
      const b = ((u1 - u0) * (v - v0) - (u - u0) * (v1 - v0)) / det;
      if (a < -0.01 || b < -0.01 || a + b > 1.01) continue;
      // x = x0 + gu (u - u0) + gv (v - v0), over this triangle.
      const gu = ((x[1] - x[0]) * (v2 - v0) - (x[2] - x[0]) * (v1 - v0)) / det;
      const gv = ((u1 - u0) * (x[2] - x[0]) - (u2 - u0) * (x[1] - x[0])) / det;
      const dx = gu / W;
      const dy = gv / H;
      const long = Math.hypot(dx, dy);
      if (long < 1e-9) continue;
      return [dx / long, dy / long];
    }
    return null;
  };
  let turned = 0;
  // A label is small, and thin strokes: a big patch, or one mostly bright,
  // is an edge between leather and trim, not lettering.
  const MOST = (200 * W) / 4096;
  for (const box of boxes) {
    if (box.x1 < box.x0) continue;
    if (
      (box.x1 - box.x0 + 1) * CELL > MOST ||
      (box.y1 - box.y0 + 1) * CELL > MOST
    )
      continue;
    let lit = 0;
    let all = 0;
    for (let y = box.y0 * CELL; y < (box.y1 + 1) * CELL && y < H; y++) {
      for (let x = box.x0 * CELL; x < (box.x1 + 1) * CELL && x < W; x++) {
        all += 1;
        if (isBright((y * W + x) * 4)) lit += 1;
      }
    }
    if (lit / all > 0.35) continue;
    const pad = 4;
    const x0 = Math.max(0, box.x0 * CELL - pad);
    const y0 = Math.max(0, box.y0 * CELL - pad);
    const x1 = Math.min(W - 1, (box.x1 + 1) * CELL + pad);
    const y1 = Math.min(H - 1, (box.y1 + 1) * CELL + pad);
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    // Under the label's middle, or failing that under any corner of it.
    const d =
      acrossAt(cx, cy) ??
      acrossAt(x0, y0) ??
      acrossAt(x1, y1) ??
      acrossAt(x0, y1) ??
      acrossAt(x1, y0);
    if (!d) continue;
    // Nearly always square to the picture: then it is a plain flip.
    const square = Math.abs(d[0]) > 0.92 || Math.abs(d[1]) > 0.92;
    const axis = square
      ? Math.abs(d[0]) > Math.abs(d[1])
        ? [1, 0]
        : [0, 1]
      : d;
    const reach = Math.hypot(x1 - x0, y1 - y0) / 2;
    const fx0 = square ? x0 : Math.max(0, Math.floor(cx - reach));
    const fy0 = square ? y0 : Math.max(0, Math.floor(cy - reach));
    const fx1 = square ? x1 : Math.min(W - 1, Math.ceil(cx + reach));
    const fy1 = square ? y1 : Math.min(H - 1, Math.ceil(cy + reach));
    for (let y = fy0; y <= fy1; y++) {
      for (let x = fx0; x <= fx1; x++) {
        if (!square && Math.hypot(x - cx, y - cy) > reach) continue;
        const along = (x - cx) * axis[0] + (y - cy) * axis[1];
        const sx = Math.round(x - 2 * along * axis[0]);
        const sy = Math.round(y - 2 * along * axis[1]);
        if (sx < 0 || sy < 0 || sx >= W || sy >= H) continue;
        const to = (y * W + x) * 4;
        const from = (sy * W + sx) * 4;
        data[to] = before[from];
        data[to + 1] = before[from + 1];
        data[to + 2] = before[from + 2];
        data[to + 3] = before[from + 3];
      }
    }
    turned += 1;
  }
  console.log(`  lettering: ${turned} of ${boxes.length} labels put right`);
  return sharp(data, { raw: { width: W, height: H, channels: 4 } })
    .png()
    .toBuffer();
}

// ---- inspect ----------------------------------------------------------------

async function inspect() {
  const { parts } = await readParts(sourceFile());
  const byAs = new Map();
  for (const part of parts.flatMap(splitPart)) {
    const list = byAs.get(part.as) ?? [];
    list.push(part);
    byAs.set(part.as, list);
  }
  for (const [as, list] of byAs) {
    const tris = list.reduce((s, p) => s + p.positions.length / 3, 0);
    const box = boxOf(list.flatMap((p) => p.positions));
    console.log(
      `${as}: ${list.length} parts, ${Math.round(tris)} triangles, box ${round(box.min, 2)} -> ${round(box.max, 2)}`,
    );
    if (as === "drop" || as === "cabin" || as === "back") continue;
    for (const part of list) {
      const bits = pieces(part.positions);
      console.log(`  ${part.name}: ${bits.length} pieces`);
      if (bits.length > 40) continue;
      for (const starts of bits) {
        const b = boxOf(starts.flatMap((i) => part.positions.slice(i, i + 3)));
        console.log(
          `    ${starts.length} tris  ${round(b.min)} -> ${round(b.max)}`,
        );
      }
    }
  }
}

if (INSPECT) {
  await inspect();
  process.exit(0);
}

// ---- the build ---------------------------------------------------------------

/** What slides across instead of being turned over: the pedals keep their
 * order, the wheel and the dials read as made. */
const SLID = new Set([
  "wheel",
  "pedals",
  "face",
  "dial_speedo",
  "dial_revs",
  "needle",
  "revs",
]);
/** Where the ground is: the tyres' bottom. */
const TYRES = /^corolla_e180_wheels_tyre_side/;
/** The driver's eyes, in the source's own frame. */
const EYE = [0.36, 1.13, -0.03];
/** How the dials read (car-cabin.ts turns the needles by these). */
const DEG = Math.PI / 180;
const DIALS = {
  dial: { from: -128 * DEG, to: 128 * DEG, top: 240 },
  revs: { rest: 1.2, per1000: 32 * DEG },
};

const triangleMids = (positions) => {
  const out = [];
  for (let i = 0; i < positions.length; i += 3) {
    out.push(
      [0, 1, 2].map(
        (k) =>
          (positions[i][k] + positions[i + 1][k] + positions[i + 2][k]) / 3,
      ),
    );
  }
  return out;
};

/** Splits a part's triangles in two by a test on each triangle's middle. */
function divide(part, test) {
  const yes = [];
  const no = [];
  triangleMids(part.positions).forEach((mid, t) =>
    (test(mid) ? yes : no).push(t * 3),
  );
  return [pick(part, yes), pick(part, no)];
}

/** A part's pieces, each with its box. */
function boxedPieces(part) {
  return pieces(part.positions).map((starts) => ({
    starts,
    box: boxOf(starts.flatMap((i) => part.positions.slice(i, i + 3))),
  }));
}

/** Splits parts into their pieces, each named by a test on its box. */
function sortPieces(list, sorter) {
  return list.flatMap((part) => {
    const out = new Map();
    for (const { starts, box } of boxedPieces(part)) {
      const as = sorter(box);
      const l = out.get(as) ?? [];
      l.push(...starts);
      out.set(as, l);
    }
    return [...out.entries()].map(([as, starts]) => pick(part, starts, as));
  });
}

/** Two groups of pieces side by side across the car, split at the widest
 * gap between them: [the left one, the right one]. */
function sideBySide(list) {
  const mids = list
    .flatMap((part) => boxedPieces(part).map(({ box }) => box.mid[0]))
    .sort((a, b) => a - b);
  let cut = mids[0];
  let widest = -1;
  for (let i = 1; i < mids.length; i++) {
    if (mids[i] - mids[i - 1] > widest) {
      widest = mids[i] - mids[i - 1];
      cut = (mids[i] + mids[i - 1]) / 2;
    }
  }
  const split = sortPieces(list, (box) =>
    box.mid[0] < cut ? "left" : "right",
  );
  return [
    split.filter((p) => p.as === "left"),
    split.filter((p) => p.as === "right"),
  ];
}

/** Fewer triangles for a part: welded, then simplified to `ratio`. */
function lighten(scratch, part, ratio) {
  if (ratio >= 1 || part.positions.length < 300) return part;
  const flat = (list, size) => {
    const out = new Float32Array(list.length * size);
    list.forEach((v, i) => {
      for (let k = 0; k < size; k++) out[i * size + k] = v[k];
    });
    return out;
  };
  const buffer = scratch.getRoot().listBuffers()[0];
  const acc = (type, array) =>
    scratch.createAccessor().setType(type).setArray(array).setBuffer(buffer);
  const prim = scratch.createPrimitive();
  prim.setAttribute("POSITION", acc("VEC3", flat(part.positions, 3)));
  if (part.uvs) prim.setAttribute("TEXCOORD_0", acc("VEC2", flat(part.uvs, 2)));
  if (part.normals)
    prim.setAttribute("NORMAL", acc("VEC3", flat(part.normals, 3)));
  if (part.shade)
    prim.setAttribute("COLOR_0", acc("SCALAR", Float32Array.from(part.shade)));
  weldPrimitive(prim);
  simplifyPrimitive(prim, {
    simplifier: MeshoptSimplifier,
    ratio,
    error: 0.004,
  });
  const idx = prim.getIndices();
  const pos = prim.getAttribute("POSITION");
  const uv = prim.getAttribute("TEXCOORD_0");
  const nor = prim.getAttribute("NORMAL");
  const shade = prim.getAttribute("COLOR_0");
  const out = {
    ...part,
    positions: [],
    uvs: uv ? [] : null,
    normals: nor ? [] : null,
    shade: shade ? [] : null,
  };
  const count = idx ? idx.getCount() : pos.getCount();
  for (let k = 0; k < count; k++) {
    const v = idx ? idx.getScalar(k) : k;
    out.positions.push(pos.getElement(v, []));
    if (uv) out.uvs.push(uv.getElement(v, []));
    if (nor) out.normals.push(nor.getElement(v, []));
    if (shade) out.shade.push(shade.getScalar(v));
  }
  for (const a of prim.listAttributes()) a.dispose();
  idx?.dispose();
  prim.dispose();
  return out;
}

const keepOf = (name) => KEEP.find(([pattern]) => pattern.test(name))[1];

/**
 * The source read and cut up by the rules, and placed as the app has it:
 * turned to face down -z, turned over to right-hand drive (or slid,
 * `SLID`), the ground at y = 0, the car's middle at z = 0.
 */
async function read() {
  const file = sourceFile();
  const { parts: all } = await readParts(file);
  const ground = all
    .filter((p) => TYRES.test(p.name))
    .reduce(
      (m, p) => p.positions.reduce((n, q) => Math.min(n, q[1]), m),
      Infinity,
    );
  if (!Number.isFinite(ground)) throw new Error("no tyres to stand on");
  const carZ = boxOf(all.flatMap((p) => p.positions)).mid[2];
  const parts = all.flatMap(splitPart).filter((p) => p.as !== "drop");
  // A part the source's author made out of proportion is put right, in the
  // source's own frame: shrunk about the middle of its box and moved.
  for (const fix of ADJUST) {
    const mid = fix.box[0].map((v, k) => (v + fix.box[1][k]) / 2);
    let moved = 0;
    for (const part of parts) {
      if (!fix.part.test(part.name)) continue;
      triangleMids(part.positions).forEach((at, t) => {
        if (at.some((v, k) => v < fix.box[0][k] || v > fix.box[1][k])) return;
        for (let o = 0; o < 3; o++) {
          const i = t * 3 + o;
          part.positions[i] = part.positions[i].map(
            (v, k) => mid[k] + (v - mid[k]) * fix.scale + fix.move[k],
          );
        }
        moved += 1;
      });
    }
    console.log(`  adjust: ${fix.what}, ${moved} triangles`);
  }
  for (const as of [
    "cabin",
    "wheel",
    "pedals",
    "seat",
    "belt",
    "dial_speedo",
    "dial_revs",
    "needle",
    "revs",
    "selector",
    "handbrake_zone",
    "stalks",
  ]) {
    if (!parts.some((p) => p.as === as))
      throw new Error(`no ${as} parts: check the rules`);
  }
  // The steering column's middle, across the car: what slides is moved
  // from one side of it to the other, and stays where it was.
  const columnX = boxOf(
    parts.filter((p) => p.as === "wheel").flatMap((p) => p.positions),
  ).mid[0];
  const slide = 2 * columnX;
  const turnedOver = ([x, y, z]) => [x, y - ground, carZ - z];
  const slidAcross = ([x, y, z]) => [slide - x, y - ground, carZ - z];

  const inked = new Map();
  const placed = parts.map((part) => {
    const slid = SLID.has(part.as);
    const at = slid ? slidAcross : turnedOver;
    const way = slid ? ([x, y, z]) => [-x, y, -z] : ([x, y, z]) => [x, y, -z];
    if (!slid && part.uvs && LETTERED.has(part.material?.getName())) {
      const list = inked.get(part.material) ?? [];
      for (let i = 0; i + 2 < part.positions.length; i += 3) {
        list.push({
          uv: [part.uvs[i], part.uvs[i + 1], part.uvs[i + 2]],
          x: [
            part.positions[i][0],
            part.positions[i + 1][0],
            part.positions[i + 2][0],
          ],
        });
      }
      inked.set(part.material, list);
    }
    const positions = [];
    const uvs = part.uvs ? [] : null;
    const normals = part.normals ? [] : null;
    // Turned over, a triangle is wound the other way.
    const order = slid ? [0, 1, 2] : [0, 2, 1];
    for (let i = 0; i + 2 < part.positions.length; i += 3) {
      for (const o of order) {
        positions.push(at(part.positions[i + o]));
        uvs?.push(part.uvs[i + o]);
        normals?.push(way(part.normals[i + o]));
      }
    }
    return { ...part, positions, uvs, normals };
  });
  bakeShade(placed);
  return {
    file,
    parts: placed,
    inked,
    eye: turnedOver(EYE),
    columnX,
  };
}

/**
 * Ambient occlusion, baked into each corner as a shade (`COLOR_0`, which
 * three multiplies into the surface's colour): the light from the sky
 * photo has no shadow of its own, so without this the footwell, the dash
 * under its screen and the roof's shade all come out as bright as the
 * bonnet. Each corner looks out over its side of the surface (48 rays,
 * cosine-weighted) and is darker for every ray that meets the cabin within
 * `REACH`; glass does not count.
 */
const REACH = 0.45;
const RAYS = 48;
const SHADE_FLOOR = 0.42;
/** Under 1: softer, so only the deep places go dark. */
const SHADE_CURVE = 0.55;
function bakeShade(parts) {
  const solid = parts.filter(
    (p) => p.as !== "glass" && p.as !== "mirror_glass",
  );
  const count = solid.reduce((n, p) => n + p.positions.length, 0);
  const flatPositions = new Float32Array(count * 3);
  let o = 0;
  for (const part of solid) {
    for (const q of part.positions) {
      flatPositions[o++] = q[0];
      flatPositions[o++] = q[1];
      flatPositions[o++] = q[2];
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.BufferAttribute(flatPositions, 3),
  );
  const bvh = new MeshBVH(geometry);
  // Directions over a hemisphere about +z, cosine-weighted (Fibonacci).
  const golden = Math.PI * (3 - Math.sqrt(5));
  const hemisphere = Array.from({ length: RAYS }, (_, i) => {
    const r = Math.sqrt((i + 0.5) / RAYS);
    const a = i * golden;
    return [r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - r * r)];
  });
  const ray = new THREE.Ray();
  const seen = new Map();
  const shadeAt = (p, n) => {
    const key = `${p.map((v) => v.toFixed(3)).join()}|${n.map((v) => v.toFixed(1)).join()}`;
    const known = seen.get(key);
    if (known !== undefined) return known;
    const z = normalize(n);
    const x = normalize(cross(Math.abs(z[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], z));
    const y = cross(z, x);
    let open = 0;
    for (const [a, b, c] of hemisphere) {
      const d = [0, 1, 2].map((k) => x[k] * a + y[k] * b + z[k] * c);
      ray.origin.set(
        p[0] + z[0] * 0.003,
        p[1] + z[1] * 0.003,
        p[2] + z[2] * 0.003,
      );
      ray.direction.set(d[0], d[1], d[2]);
      if (!bvh.raycastFirst(ray, THREE.DoubleSide, 0, REACH)) open += 1;
    }
    const shade =
      SHADE_FLOOR + (1 - SHADE_FLOOR) * (open / RAYS) ** SHADE_CURVE;
    seen.set(key, shade);
    return shade;
  };
  const started = Date.now();
  for (const part of solid) {
    if (!part.normals) continue;
    part.shade = part.positions.map((q, i) => shadeAt(q, part.normals[i]));
  }
  console.log(
    `  shade: ${seen.size} corners in ${((Date.now() - started) / 1000).toFixed(1)} s`,
  );
}

/** Lamps lit one side at a time. */
const SIDED = new Set([
  "lamp_indicator",
  "lamp_rear_indicator",
  "lamp_repeater",
]);

/**
 * Each lamp piece by what it does, from where it is (its box in the
 * car's frame, |x| from the middle) and what it is made of. Front, each
 * side: the outer lens, the black housing, the dipped beam's projector
 * (its bowl and small lens), the main beam's bowl and lens, the LED
 * running lights (four bowls and lenses), the indicator (its amber and
 * its lens, at the lamp's foot). Rear: the tail and brake lamps (red), the
 * bumper's red reflectors (never lit), the reversing lamps on the boot
 * lid, the indicators on the body. Below each door mirror its indicator's
 * lens; the front fog lamps' lenses are not lit.
 */
function lampRoles(parts) {
  const out = new Map();
  const add = (role, part, starts) => {
    const list = out.get(role) ?? [];
    list.push(pick(part, starts));
    out.set(role, list);
  };
  for (const part of parts) {
    const material = part.material?.getName() ?? "";
    for (const { starts, box } of boxedPieces(part)) {
      const across = Math.abs(box.mid[0]);
      const n = starts.length;
      const [, y] = box.mid;
      let role;
      if (/^corolla_e180_frontlights_/.test(part.name)) {
        if (material === "plastic1") role = "lamp_housing";
        else if (material === "Material.014") role = "lamp_indicator";
        else if (material === "klosz") {
          if (n >= 50) role = "lamp_lens";
          else if (across > 0.6 && across < 0.7) role = "lamp_high";
          else if (across > 0.48 && across < 0.57 && y > 0.64)
            role = "lamp_low";
          else if (y < 0.675) role = "lamp_indicator";
          else role = "lamp_drl";
        } else if (n >= 150) role = "lamp_high";
        else if (n >= 90) role = "lamp_low";
        else role = "lamp_drl";
      } else if (material === "Material.005") {
        role = y < 0.45 ? "unlit" : "lamp_tail";
      } else if (material === "Material.003") {
        role = across < 0.6 ? "lamp_reverse" : "lamp_rear_indicator";
      } else if (material === "klosz") {
        role = y > 0.9 ? "lamp_repeater" : "unlit";
      } else {
        role = "unlit";
      }
      add(role, part, starts);
    }
  }
  return out;
}

/**
 * Gives the paint the board's wrap layout (scripts/build-car-wrap.mjs,
 * public/assets/board/sponsors/saloon-wrap.json): each triangle laid on
 * the view it faces most, at the template's scale, after this car's paint
 * is fitted to the board saloon's (the same Corolla, at the board's size).
 * Returns where the board's roof board stands, in this car's frame.
 */
function wrapUvs(paint) {
  const wrap = JSON.parse(
    readFileSync(
      path.join(ROOT, "public/assets/board/sponsors/saloon-wrap.json"),
      "utf8",
    ),
  );
  const ours = boxOf(paint.flatMap((p) => p.positions));
  const theirs = wrap.box;
  const size = [0, 1, 2].map((k) => theirs.max[k] - theirs.min[k]);
  const toBoard = (q) =>
    [0, 1, 2].map(
      (k) => theirs.min[k] + ((q[k] - ours.min[k]) / ours.size[k]) * size[k],
    );
  const fromBoard = (k, v) =>
    ours.min[k] + ((v - theirs.min[k]) / size[k]) * ours.size[k];
  const [xmin, , zmin] = theirs.min;
  const [xmax, ymax, zmax] = theirs.max;
  const place = (view, [x, y, z]) => {
    const v = wrap.views[view];
    const k = v.scale;
    switch (view) {
      case "left":
        return [v.x + (z - zmin) * k, v.y + (ymax - y) * k];
      case "right":
        return [v.x + (zmax - z) * k, v.y + (ymax - y) * k];
      case "top":
        return [v.x + (zmax - z) * k, v.y + (x - xmin) * k];
      case "bottom":
        return [v.x + (zmax - z) * k, v.y + (xmax - x) * k];
      case "front":
        return [v.x + (xmax - x) * k, v.y + (ymax - y) * k];
      default:
        return [v.x + (x - xmin) * k, v.y + (ymax - y) * k];
    }
  };
  const viewOf = ([a, b, c]) => {
    const n = cross(sub(b, a), sub(c, a));
    const [ax, ay, az] = n.map(Math.abs);
    if (ay >= ax && ay >= az) return n[1] > 0 ? "top" : "bottom";
    if (ax >= az) return n[0] > 0 ? "right" : "left";
    return n[2] > 0 ? "back" : "front";
  };
  for (const part of paint) {
    const uvs = [];
    for (let i = 0; i < part.positions.length; i += 3) {
      const tri = part.positions.slice(i, i + 3).map(toBoard);
      const view = viewOf(tri);
      for (const q of tri) {
        const [u, v] = place(view, q);
        uvs.push([u / wrap.atlas.width, v / wrap.atlas.height]);
      }
    }
    part.uvs = uvs;
  }
  const board = wrap.landmarks.roof.board;
  return { y: fromBoard(1, board.y), z: fromBoard(2, board.z) };
}

async function build(tierName, tier, source) {
  const { parts, inked } = source;
  const scratch = new Document();
  scratch.createBuffer();
  const of = (as) => parts.filter((p) => p.as === as);
  const points = (list) => list.flatMap((p) => p.positions);

  // ---- the document ----
  const doc = new Document();
  doc.createExtension(EXTTextureWebP);
  const buffer = doc.createBuffer();
  const scene = doc.createScene("cabin");
  const root = doc.createNode("cabin-root");
  scene.addChild(root);

  const textures = new Map();
  // One copy of each source picture at each size, however many materials
  // use it (the fabric's bumps serve the roof lining, carpet and belts).
  const sourceIds = new Map();
  const textureCopy = async (texture, key, size, quality, lettered, lift) => {
    if (!texture) return null;
    if (!sourceIds.has(texture)) sourceIds.set(texture, sourceIds.size);
    const id = `${sourceIds.get(texture)}|${size}|${lettered ? "inked" : ""}|${lift ?? ""}`;
    if (!textures.has(id)) {
      const bytes = lettered
        ? await unmirrorLabels(texture.getImage(), lettered)
        : texture.getImage();
      let picture = sharp(bytes);
      if (lift)
        picture = sharp(await picture.linear(lift[0], lift[1]).toBuffer());
      const image = await picture
        .resize(size, size, { fit: "inside", withoutEnlargement: true })
        .webp({ quality })
        .toBuffer();
      textures.set(
        id,
        doc.createTexture(key).setImage(image).setMimeType("image/webp"),
      );
    }
    return textures.get(id);
  };
  const glowExt = doc.createExtension(KHRMaterialsEmissiveStrength);
  const tiling = doc.createExtension(KHRTextureTransform);
  const sheenExt = doc.createExtension(KHRMaterialsSpecular);
  const tint = doc
    .createMaterial("glass")
    .setBaseColorFactor([0.06, 0.08, 0.09, 0.18])
    .setAlphaMode("BLEND")
    .setMetallicFactor(0)
    .setRoughnessFactor(0.05);
  const materials = new Map();
  const ownMaterial = async (source) => {
    const key = source ?? "none";
    if (!materials.has(key)) {
      const name = source?.getName() ?? "plain";
      const m = doc.createMaterial(name);
      if (source) {
        m.setBaseColorFactor(source.getBaseColorFactor())
          .setMetallicFactor(source.getMetallicFactor())
          .setRoughnessFactor(source.getRoughnessFactor())
          .setEmissiveFactor(source.getEmissiveFactor())
          .setAlphaMode(source.getAlphaMode())
          .setAlphaCutoff(source.getAlphaCutoff())
          .setDoubleSided(source.getDoubleSided());
        const sharp2 = SHARP[name] ?? 1;
        const finish = FINISH[name];
        if (finish?.roughness !== undefined)
          m.setRoughnessFactor(finish.roughness);
        if (finish?.metallic !== undefined)
          m.setMetallicFactor(finish.metallic);
        if (finish?.colour) m.setBaseColorFactor(finish.colour);
        // The glow of the dials and screens, and plastics' own sheen.
        const strength = source
          .getExtension("KHR_materials_emissive_strength")
          ?.getEmissiveStrength();
        if (strength && strength !== 1) {
          m.setExtension(
            "KHR_materials_emissive_strength",
            glowExt.createEmissiveStrength().setEmissiveStrength(strength),
          );
        }
        const specular = source.getExtension("KHR_materials_specular");
        if (specular) {
          m.setExtension(
            "KHR_materials_specular",
            sheenExt
              .createSpecular()
              .setSpecularFactor(specular.getSpecularFactor())
              .setSpecularColorFactor(specular.getSpecularColorFactor()),
          );
        }
        if (SWAP[name]) {
          await wear(m, SWAP[name]);
          materials.set(key, m);
          return m;
        }
        const colour = await textureCopy(
          source.getBaseColorTexture(),
          `${name}-colour`,
          tier.texture * sharp2,
          84,
          inked.get(source),
          LIFT[name],
        );
        if (colour) m.setBaseColorTexture(colour);
        if (tierName === "high") {
          const bumps = await textureCopy(
            source.getNormalTexture(),
            `${name}-bumps`,
            tier.texture * (BUMPS[name] ?? 0.5),
            86,
          );
          if (bumps)
            m.setNormalTexture(bumps).setNormalScale(source.getNormalScale());
        }
        const shine = await textureCopy(
          source.getMetallicRoughnessTexture(),
          `${name}-shine`,
          tier.texture / 2,
          84,
        );
        if (shine) m.setMetallicRoughnessTexture(shine);
        const glow = await textureCopy(
          source.getEmissiveTexture(),
          `${name}-glow`,
          tier.texture * sharp2,
          84,
        );
        if (glow) m.setEmissiveTexture(glow);
      }
      materials.set(key, m);
    }
    return materials.get(key);
  };

  /** A photographed material's picture, once per file and size. */
  const fromFile = async (file, key, size, quality, prepare) => {
    const id = `${file}|${size}`;
    if (!textures.has(id)) {
      if (!existsSync(file))
        throw new Error(`Missing ${file}: download it first`);
      let picture = sharp(file);
      if (prepare) picture = prepare(picture);
      const image = await picture
        .resize(size, size, { fit: "inside", withoutEnlargement: true })
        .webp({ quality })
        .toBuffer();
      textures.set(
        id,
        doc.createTexture(key).setImage(image).setMimeType("image/webp"),
      );
    }
    return textures.get(id);
  };
  /** A material dressed in a photographed one (`SWAP`). */
  async function wear(m, swap) {
    const file = (kind) =>
      path.join(MATERIALS, swap.id, `${swap.id}_1K-JPG_${kind}.jpg`);
    const tint = swap.tint ?? 1;
    m.setBaseColorTexture(
      await fromFile(
        file("Color"),
        `${swap.id}-colour`,
        tier.texture * (swap.colour ?? 1),
        84,
        swap.lift ? (p) => p.linear(swap.lift[0], swap.lift[1]) : null,
      ),
    ).setBaseColorFactor([tint, tint, tint, 1]);
    if (tierName === "high") {
      m.setNormalTexture(
        await fromFile(
          file("NormalGL"),
          `${swap.id}-bumps`,
          tier.texture * (swap.bumps ?? 0.5),
          86,
        ),
      );
    }
    // Roughness in green, as glTF reads it; metal none.
    m.setMetallicRoughnessTexture(
      await fromFile(
        file("Roughness"),
        `${swap.id}-shine`,
        tier.texture / 2,
        80,
        (p) => p.toColourspace("srgb"),
      ),
    )
      .setMetallicFactor(0)
      .setRoughnessFactor(1);
    const repeat = swap.repeat ?? 1;
    if (repeat !== 1) {
      for (const info of [
        m.getBaseColorTextureInfo(),
        m.getNormalTextureInfo(),
        m.getMetallicRoughnessTextureInfo(),
      ]) {
        if (!info) continue;
        info.setExtension(
          "KHR_texture_transform",
          tiling.createTransform().setScale([repeat, repeat]),
        );
      }
    }
  }

  const accessor = (type, array) =>
    doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
  function primitive(positions, uvs, normals, material, shade, keepUvs) {
    const prim = doc.createPrimitive().setMaterial(material);
    const flat = (list, size) => {
      const out = new Float32Array(list.length * size);
      list.forEach((v, i) => {
        for (let k = 0; k < size; k++) out[i * size + k] = v[k];
      });
      return out;
    };
    prim.setAttribute("POSITION", accessor("VEC3", flat(positions, 3)));
    const textured =
      material.getBaseColorTexture() ||
      material.getNormalTexture() ||
      material.getMetallicRoughnessTexture() ||
      material.getEmissiveTexture();
    if (uvs && (textured || keepUvs))
      prim.setAttribute("TEXCOORD_0", accessor("VEC2", flat(uvs, 2)));
    if (normals)
      prim.setAttribute("NORMAL", accessor("VEC3", flat(normals, 3)));
    if (shade) {
      // A byte a channel is plenty for a shade.
      const bytes = new Uint8Array(shade.length * 3);
      shade.forEach((v, i) =>
        bytes.fill(Math.round(v * 255), i * 3, i * 3 + 3),
      );
      prim.setAttribute("COLOR_0", accessor("VEC3", bytes).setNormalized(true));
    }
    weldPrimitive(prim);
    return prim;
  }
  /** A mesh of parts, one primitive a material, lightened part by part. */
  async function meshOf(name, list, frame, { keep, glass, keepUvs } = {}) {
    const byMaterial = new Map();
    for (const raw of list) {
      const part = lighten(
        scratch,
        raw,
        (keep ?? keepOf(raw.name)) * tier.detail,
      );
      const l = byMaterial.get(part.material) ?? [];
      l.push(part);
      byMaterial.set(part.material, l);
    }
    const mesh = doc.createMesh(name);
    for (const [source, own] of byMaterial) {
      const positions = own.flatMap((p) => p.positions);
      if (!positions.length) continue;
      const uvs = own.every((p) => p.uvs) ? own.flatMap((p) => p.uvs) : null;
      const normals = own.every((p) => p.normals)
        ? own.flatMap((p) => p.normals)
        : null;
      const shade =
        !glass && own.every((p) => p.shade)
          ? own.flatMap((p) => p.shade)
          : null;
      mesh.addPrimitive(
        primitive(
          frame ? positions.map((p) => frame.local(p)) : positions,
          uvs,
          frame && normals ? normals.map((n) => frame.turned(n)) : normals,
          glass ? tint : await ownMaterial(source),
          shade,
          keepUvs,
        ),
      );
    }
    return mesh;
  }
  const straight = (origin) => ({
    origin,
    q: [0, 0, 0, 1],
    local: (p) => sub(p, origin),
    turned: (n) => n,
  });
  const facingFrame = (origin, axis) => {
    const f = facing(axis);
    return {
      origin,
      q: f.q,
      local: (p) => f.local(p, origin),
      turned: f.turned,
    };
  };
  /**
   * A part that moves: a bare node where it pivots, facing the way it
   * moves about, and its shape in a node under that. `parent` is a pivot
   * it rides on (the headrest on the seat's back, the back on the seat).
   */
  const origins = new Map();
  async function pivot(name, list, frame, { parent, keep } = {}) {
    const mesh = await meshOf(name, list, frame, { keep });
    const at = doc.createNode(name).setRotation(frame.q);
    const over = parent ? origins.get(parent) : [0, 0, 0];
    at.setTranslation(sub(frame.origin, over));
    origins.set(at, frame.origin);
    at.addChild(doc.createNode(`${name}_shape`).setMesh(mesh));
    (parent ?? root).addChild(at);
    return at;
  }
  /** A part that stays still but the app finds by name. */
  async function still(name, list, options) {
    const node = doc
      .createNode(name)
      .setMesh(await meshOf(name, list, null, options));
    root.addChild(node);
    return node;
  }
  const report = {};
  /** The gate plate's width and depth (`extras.gate`). */
  let gateSize = [0, 0];
  const toDriver = (normal) => (normal[2] < 0 ? normal.map((v) => -v) : normal);

  // The steering wheel turns about its column: the flat its rim lies in.
  const wheelPoints = points(of("wheel"));
  const rim = planeOf(wheelPoints);
  const rimBox = boxOf(wheelPoints);
  const column = toDriver(rim.normal);
  const hub = sub(
    rimBox.mid,
    scale(column, dot(sub(rimBox.mid, rim.mid), column)),
  );
  await pivot("wheel", of("wheel"), facingFrame(hub, column));
  report.hub = hub;

  // The pedals: the brake left, the accelerator right, each hanging from a
  // hinge at the top of its arm and turning about x.
  const [brake, accel] = sideBySide(of("pedals"));
  for (const [name, list] of [
    ["pedal_brake", brake],
    ["pedal_accel", accel],
  ]) {
    const box = boxOf(points(list));
    const near = points(list).filter((p) => p[1] > box.max[1] - 0.02);
    const z = near.reduce((s, p) => s + p[2], 0) / near.length;
    const hinge = [box.mid[0], box.max[1], z];
    await pivot(name, list, straight(hinge));
    report[name] = hinge;
  }
  // The clutch hangs left of the brake, as far from it as the brake is
  // from the accelerator.
  {
    const b = boxOf(points(brake));
    const a = boxOf(points(accel));
    report.clutch = [
      b.mid[0] - (a.mid[0] - b.mid[0]),
      report.pedal_brake[1],
      report.pedal_brake[2],
    ];
  }

  // The needles turn about a pin through the middle of their dial's face.
  for (const [name, dial] of [
    ["needle", "dial_speedo"],
    ["revs", "dial_revs"],
  ]) {
    const face = points(of(dial));
    const pin = boxOf(face).mid;
    await pivot(
      name,
      of(name),
      facingFrame(pin, toDriver(planeOf(face).normal)),
      { keep: 1 },
    );
  }
  await still(
    "cluster",
    [...of("dial_speedo"), ...of("dial_revs"), ...of("face")],
    { keep: 1 },
  );

  // The driver's seat slides on its runners; its back leans about the
  // bottom of the back; the headrest rides up and down on the back.
  const seatParts = sortPieces(of("seat"), (box) =>
    box.min[1] > 0.99 - 0
      ? "headrest"
      : box.max[1] > 0.9
        ? "seat_back"
        : "seat",
  );
  const named = (as) => seatParts.filter((p) => p.as === as);
  const seatBox = boxOf(points(named("seat")));
  const seat = await pivot(
    "seat",
    named("seat"),
    straight([seatBox.mid[0], seatBox.min[1], seatBox.mid[2]]),
  );
  const backBox = boxOf(points(named("seat_back")));
  const back = await pivot(
    "seat_back",
    named("seat_back"),
    straight([backBox.mid[0], backBox.min[1] + 0.05, backBox.min[2] + 0.06]),
    { parent: seat },
  );
  const headBox = boxOf(points(named("headrest")));
  await pivot(
    "headrest",
    named("headrest"),
    straight([headBox.mid[0], headBox.min[1], headBox.mid[2]]),
    { parent: back },
  );

  // The driver's belt, hanging from its loop on the pillar.
  const beltBox = boxOf(points(of("belt")));
  await pivot(
    "belt",
    of("belt"),
    straight([beltBox.mid[0], beltBox.max[1], beltBox.mid[2]]),
  );

  // The mirrors' glass, each facing the way it looks.
  const mirrorGlass = async (name, list) => {
    const glass = points(list);
    if (!glass.length) return;
    await pivot(
      name,
      list,
      facingFrame(boxOf(glass).mid, toDriver(planeOf(glass).normal)),
      { keep: 1 },
    );
  };
  await mirrorGlass("mirror_rear", of("mirror_rear"));
  const [leftGlass, rightGlass] = sideBySide(of("mirror_glass"));
  await mirrorGlass("mirror_left", leftGlass);
  await mirrorGlass("mirror_right", rightGlass);

  // The stalks turn where they meet the column; the indicators are on the
  // right, as on the Japanese cars most Kenyans drive.
  const [wiper, indicator] = sideBySide(of("stalks"));
  for (const [name, list, inner] of [
    ["stalk_wiper", wiper, (b) => b.max[0]],
    ["stalk_indicator", indicator, (b) => b.min[0]],
  ]) {
    const box = boxOf(points(list));
    await pivot(name, list, straight([inner(box), box.mid[1], box.mid[2]]));
  }

  // The CVT's selector, at its foot.
  const selBox = boxOf(points(of("selector")));
  report.shifter = [selBox.mid[0], selBox.min[1], selBox.mid[2]];
  await pivot("selector", of("selector"), straight(report.shifter));
  // The flat plate of its gate, lettered P R N D, which a manual's boot
  // (made in code) covers: its middle, on top, and how big it is.
  const plate = of("cabin")
    .filter((p) => /^corolla_e180_dashboard\.001_M_dashboard/.test(p.name))
    .flatMap(
      (p) =>
        divide(
          p,
          ([x, y, z]) =>
            Math.abs(x) < 0.07 && y > 0.48 && y < 0.53 && z > -0.66 && z < -0.4,
        )[0].positions,
    );
  const plateBox = boxOf(plate);
  report.gate = [plateBox.mid[0], plateBox.max[1], plateBox.mid[2]];
  gateSize = round([plateBox.size[0], plateBox.size[2]]);

  // The handbrake lifts about the back of its lever.
  const brakeZone = sortPieces(of("handbrake_zone"), (box) =>
    box.min[1] > 0.505 ? "handbrake" : "cabin",
  );
  const lever = brakeZone.filter((p) => p.as === "handbrake");
  const leverBox = boxOf(points(lever));
  report.handbrake = [leverBox.mid[0], leverBox.min[1], leverBox.max[2]];
  await pivot("handbrake", lever, straight(report.handbrake));
  const stillCabin = [
    ...of("cabin"),
    ...brakeZone.filter((p) => p.as === "cabin"),
  ];

  // Pieces to look at by eye (CABIN_PROBE=1).
  let n = 0;
  for (const part of of("probe")) {
    for (const { starts } of boxedPieces(part)) {
      await still(`probe_${n++}`, [pick(part, starts)], { keep: 1 });
    }
  }

  // Outside: the wheels, and each lamp by what it does (`lampRoles`): the
  // app lights them as the car's own switches would.
  await still("wheels", of("wheels"));
  const roles = lampRoles([
    ...of("lamp_head"),
    ...of("lamp_indicator"),
    ...of("lamp_tail"),
    ...of("lamp_reverse"),
    ...of("lamp_repeater"),
  ]);
  for (const [role, list] of roles) {
    if (role === "unlit") continue;
    const options = { keep: 1 };
    if (SIDED.has(role)) {
      const [left, right] = sideBySide(list);
      await still(`${role}_left`, left, options);
      await still(`${role}_right`, right, options);
    } else {
      await still(role, list, options);
    }
  }
  stillCabin.push(...(roles.get("unlit") ?? []));

  // The paint, laid out on the board's wrap template so every school's
  // saloon livery fits it (`wrapUvs`), and where its roof board stands.
  const paint = of("paint");
  const roofBoard = wrapUvs(paint);
  await still("paint", paint, { keepUvs: true });

  await still("glass", of("glass"), { glass: true, keep: 1 });
  await still("cabin", stillCabin);

  const eye = source.eye;
  root.setExtras({
    eye: round(eye),
    gate: gateSize,
    roof: { y: round([roofBoard.y])[0], z: round([roofBoard.z])[0] },
    ...DIALS,
  });
  for (const [name, at] of Object.entries({
    clutch: report.clutch,
    gate: report.gate,
  })) {
    root.addChild(
      doc.createNode(`anchor_${name}`).setTranslation(round(at, 4)),
    );
  }

  // ---- packed ----
  const tris = () =>
    doc
      .getRoot()
      .listMeshes()
      .flatMap((m) => m.listPrimitives())
      .reduce(
        (s, p) =>
          s +
          (p.getIndices()?.getCount() ??
            p.getAttribute("POSITION").getCount()) /
            3,
        0,
      );
  const triangles = Math.round(tris());
  await doc.transform(
    prune({ keepLeaves: true }),
    quantize({
      quantizePosition: 14,
      quantizeNormal: 10,
      quantizeTexcoord: 12,
    }),
    meshopt({ encoder: MeshoptEncoder, level: "high" }),
  );
  const bytes = await io.writeBinary(doc);
  const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 10);
  const name = `${tier.file}.${hash}.glb`;
  writeFileSync(path.join(OUT, name), bytes);
  const kb = bytes.byteLength / 1024;
  console.log(tierName, {
    file: name,
    kb: Math.round(kb),
    triangles,
    textures: doc.getRoot().listTextures().length,
    eye: round(eye),
    ...Object.fromEntries(
      Object.entries(report).map(([k, v]) => [k, round(v)]),
    ),
  });
  if (kb > tier.budgetKb)
    overBudget.push(
      `${tierName}: ${Math.round(kb)} kB is over its ${tier.budgetKb} kB budget`,
    );
  return name;
}

// ---- around the car -------------------------------------------------------------

/** Where the downloads for the car's surroundings are. */
const AROUND = path.join(os.homedir(), "Downloads", "cabin");
/**
 * The yard the car is parked in: Poly Haven's "Driving School" by Sergej
 * Majboroda (CC0), its tonemapped 8K photo, shrunk per tier. The app
 * projects it onto the ground round the car (drei `Environment ground`).
 */
const YARD = path.join(AROUND, "driving-school", "driving_school.jpg");
const YARD_SIZES = { high: 4096, low: 2048 };
/**
 * The roadside billboard: "Metal Billboard Advertising Single Sided
 * [Free]" by Jotrain Models (CC BY 4.0), 12 m tall.
 */
const BILLBOARD = path.join(AROUND, "billboard", "scene.gltf");
const BILLBOARD_BUDGET_KB = 400;

const hashed = (stem, ext, bytes) => {
  const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 10);
  const name = `${stem}.${hash}.${ext}`;
  writeFileSync(path.join(OUT, name), bytes);
  return { name, kb: Math.round(bytes.byteLength / 1024) };
};

async function buildYard() {
  if (!existsSync(YARD)) throw new Error(`Missing ${YARD}: download it first`);
  const out = {};
  for (const [tierName, size] of Object.entries(YARD_SIZES)) {
    const bytes = await sharp(YARD)
      .resize(size, size / 2)
      .webp({ quality: tierName === "high" ? 74 : 72 })
      .toBuffer();
    const file = hashed(
      `yard${tierName === "low" ? "-low" : ""}`,
      "webp",
      bytes,
    );
    console.log("yard", tierName, file);
    out[tierName] = `/assets/lesson/cabin/${file.name}`;
  }
  return out;
}

/**
 * The billboard turned to face +z (toward the car), its pole's foot at the
 * origin; the front of its panel cut out as `face`, with UVs across the
 * whole panel (glTF's way: v = 0 at the top) for the app's own picture;
 * everything else `frame`, in the model's own material.
 */
async function buildBillboard() {
  if (!existsSync(BILLBOARD))
    throw new Error(`Missing ${BILLBOARD}: download it first`);
  const { parts } = await readParts(BILLBOARD);
  const foot = parts.reduce(
    (m, p) => p.positions.reduce((n, q) => Math.min(n, q[1]), m),
    Infinity,
  );
  // A quarter turn about y: the model's +x (its face) becomes +z.
  const turn = ([x, y, z]) => [-z, y, x];
  const placed = parts.map((part) => ({
    ...part,
    positions: part.positions.map(([x, y, z]) => turn([x, y - foot, z])),
    normals: part.normals?.map(turn) ?? null,
  }));
  // The panel's front: the triangles facing +z, standing furthest forward.
  // (The floodlights share its mesh, a metre further forward: only big
  // triangles count.)
  const front = (part) => {
    const big = [];
    for (let i = 0; i < part.positions.length; i += 3) {
      const [a, b, c] = part.positions.slice(i, i + 3);
      const facingZ = part.normals
        ? (part.normals[i][2] +
            part.normals[i + 1][2] +
            part.normals[i + 2][2]) /
          3
        : 0;
      const area = Math.hypot(...cross(sub(b, a), sub(c, a))) / 2;
      if (facingZ > 0.9 && area > 0.5) big.push([i, (a[2] + b[2] + c[2]) / 3]);
    }
    const reach = big.reduce((m, [, z]) => Math.max(m, z), -Infinity);
    const yes = big.filter(([, z]) => z > reach - 0.03).map(([i]) => i);
    const taken = new Set(yes);
    const no = [];
    for (let i = 0; i < part.positions.length; i += 3)
      if (!taken.has(i)) no.push(i);
    return { yes, no };
  };
  const panel = placed.filter((p) => /^Object_6/.test(p.name));
  const faces = [];
  const frames = placed.filter((p) => !/^Object_6/.test(p.name));
  for (const part of panel) {
    const { yes, no } = front(part);
    faces.push(pick(part, yes));
    frames.push(pick(part, no));
  }
  const facePoints = faces.flatMap((p) => p.positions);
  if (!facePoints.length) throw new Error("billboard: no face found");
  const box = boxOf(facePoints);

  const doc = new Document();
  doc.createExtension(EXTTextureWebP);
  const buffer = doc.createBuffer();
  const scene = doc.createScene("billboard");
  const root = doc.createNode("billboard-root");
  scene.addChild(root);
  root.setExtras({
    face: round([box.size[0], box.size[1]]),
    credit:
      '"Metal Billboard Advertising Single Sided [Free]" by Jotrain Models, CC BY 4.0',
  });
  const accessor = (type, array) =>
    doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
  const flat = (list, size) => {
    const out = new Float32Array(list.length * size);
    list.forEach((v, i) => {
      for (let k = 0; k < size; k++) out[i * size + k] = v[k];
    });
    return out;
  };
  const source = parts[0].material;
  const texture = async (t, size, quality = 84) =>
    t
      ? doc
          .createTexture(t.getName() || "billboard")
          .setImage(
            await sharp(t.getImage())
              .resize(size, size, { fit: "inside" })
              .webp({ quality })
              .toBuffer(),
          )
          .setMimeType("image/webp")
      : null;
  const steel = doc
    .createMaterial("billboard")
    .setBaseColorFactor(source.getBaseColorFactor())
    .setMetallicFactor(source.getMetallicFactor())
    .setRoughnessFactor(source.getRoughnessFactor())
    .setAlphaMode(source.getAlphaMode())
    .setAlphaCutoff(source.getAlphaCutoff())
    .setDoubleSided(source.getDoubleSided())
    .setEmissiveFactor([0, 0, 0]);
  const colour = await texture(source.getBaseColorTexture(), 1024);
  if (colour) steel.setBaseColorTexture(colour);
  const shine = await texture(source.getMetallicRoughnessTexture(), 512);
  if (shine) steel.setMetallicRoughnessTexture(shine);
  const bumps = await texture(source.getNormalTexture(), 512, 90);
  if (bumps) steel.setNormalTexture(bumps);
  const frameMesh = doc.createMesh("frame");
  const framePrim = doc
    .createPrimitive()
    .setMaterial(steel)
    .setAttribute(
      "POSITION",
      accessor(
        "VEC3",
        flat(
          frames.flatMap((p) => p.positions),
          3,
        ),
      ),
    )
    .setAttribute(
      "TEXCOORD_0",
      accessor(
        "VEC2",
        flat(
          frames.flatMap((p) => p.uvs),
          2,
        ),
      ),
    )
    .setAttribute(
      "NORMAL",
      accessor(
        "VEC3",
        flat(
          frames.flatMap((p) => p.normals),
          3,
        ),
      ),
    );
  weldPrimitive(framePrim);
  frameMesh.addPrimitive(framePrim);
  root.addChild(doc.createNode("frame").setMesh(frameMesh));
  // The face: plain white until the app gives it its picture.
  const paper = doc
    .createMaterial("face")
    .setBaseColorFactor([1, 1, 1, 1])
    .setRoughnessFactor(0.75)
    .setMetallicFactor(0);
  const faceUvs = facePoints.map(([x, y]) => [
    (x - box.min[0]) / box.size[0],
    (box.max[1] - y) / box.size[1],
  ]);
  const facePrim = doc
    .createPrimitive()
    .setMaterial(paper)
    .setAttribute("POSITION", accessor("VEC3", flat(facePoints, 3)))
    .setAttribute("TEXCOORD_0", accessor("VEC2", flat(faceUvs, 2)))
    .setAttribute(
      "NORMAL",
      accessor(
        "VEC3",
        flat(
          facePoints.map(() => [0, 0, 1]),
          3,
        ),
      ),
    );
  weldPrimitive(facePrim);
  root.addChild(
    doc
      .createNode("face")
      .setMesh(doc.createMesh("face").addPrimitive(facePrim)),
  );
  await doc.transform(
    // The face keeps its UVs though its material has no picture yet: the
    // app gives it one.
    prune({ keepLeaves: true, keepAttributes: true }),
    quantize({
      quantizePosition: 14,
      quantizeNormal: 10,
      quantizeTexcoord: 12,
    }),
    meshopt({ encoder: MeshoptEncoder, level: "high" }),
  );
  const file = hashed("billboard", "glb", await io.writeBinary(doc));
  console.log("billboard", file, { face: root.getExtras().face });
  if (file.kb > BILLBOARD_BUDGET_KB)
    overBudget.push(
      `billboard: ${file.kb} kB is over its ${BILLBOARD_BUDGET_KB} kB budget`,
    );
  return `/assets/lesson/cabin/${file.name}`;
}

/** Tiers that came out too heavy: said after both are written. */
const overBudget = [];
await MeshoptSimplifier.ready;
await MeshoptEncoder.ready;
const source = await read();
mkdirSync(OUT, { recursive: true });
for (const old of readdirSync(OUT)) {
  if (
    /^(cabin|cabin-low|billboard|yard|yard-low)\.[0-9a-f]+\.(glb|webp)$/.test(
      old,
    )
  )
    rmSync(path.join(OUT, old));
}
const files = {};
for (const [tierName, tier] of Object.entries(TIERS)) {
  files[tierName] =
    `/assets/lesson/cabin/${await build(tierName, tier, source)}`;
}
const yard = await buildYard();
const billboard = await buildBillboard();
writeFileSync(
  GEN,
  `// Written by scripts/build-cockpit.mjs (npm run build:cockpit). Do not edit.

/** The cabin's built files, by quality tier. */
export const CABIN_FILES = ${JSON.stringify(files, null, 2)} as const;

/** The yard round the parked car, by quality tier (Poly Haven, CC0). */
export const YARD_FILES = ${JSON.stringify(yard, null, 2)} as const;

/** The roadside billboard (Jotrain Models, CC BY 4.0). */
export const BILLBOARD_FILE = ${JSON.stringify(billboard)};
`,
);
// Written as the repository's Prettier would (`npm run format:check`).
execFileSync("npx", ["prettier", "--write", GEN], { stdio: "ignore" });
console.log(`Wrote ${path.relative(ROOT, GEN)}`);
if (overBudget.length) throw new Error(overBudget.join("\n"));
