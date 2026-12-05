/**
 * Builds the car's cabin for theory chapter 5, "In the driver's seat"
 * (docs/3d.md, Cabin): the dashboard, seats, pedals, stalks and the rest a
 * learner sees and works from the driver's seat, out of a downloaded model
 * (who made it, and its licence: docs/asset-rights.md).
 *
 * The source is the "Volvo S90 Recharge" by lazercar (CC BY 4.0), a
 * left-hand-drive automatic. Kenya drives on the left, so the cabin is
 * turned over across the car into a right-hand-drive one. What must not be
 * turned over is slid across instead: the pedals (brake left of the
 * accelerator in every car) and the steering wheel (its buttons and badge
 * read as made). Lettering on what was turned over is put right in the
 * pictures themselves (`unmirrorLabels`). The stalks are turned over with
 * the rest, which leaves the indicators on the right, as on the Japanese
 * cars most Kenyans drive.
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
 *   selector        the automatic's gear selector, node at its foot
 *   seat            the driver's seat, node at the middle of its runners
 *   belt            the driver's belt as it hangs on the pillar
 *   mirror_rear     the rear-view mirror, node where it hangs
 *   mirror_left, mirror_right   the door mirrors' glass, node mid-glass,
 *                   z the way the glass faces
 *   cluster, screen the instrument screen and the centre screen (the app
 *                   draws on them)
 *   anchor_clutch, anchor_shifter, anchor_handbrake   bare nodes where the
 *                   parts made in code go (made-parts.tsx)
 * and `extras.eye` on the root: the driver's eyes.
 *
 * The download is not in the repository:
 *   ~/Downloads/cabin/volvo-s90/<file>.glb   (or CABIN_ASSETS=<dir>)
 *
 * Run:   node scripts/build-cockpit.mjs            build both tiers
 *        node scripts/build-cockpit.mjs --inspect  list the source's parts
 */
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";

import { Document, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, EXTTextureWebP } from "@gltf-transform/extensions";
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

/** Each tier's most weight once built, and how fine it is drawn. */
const TIERS = {
  high: { file: "cabin", budgetKb: 1700, texture: 1024, detail: 1 },
  low: { file: "cabin-low", budgetKb: 800, texture: 512, detail: 0.6 },
};
/** Pictures with small print the learner reads (the dials, the switches). */
const SHARP = { M_dashboard: 2, "M_dashboard.001": 2, M_Steering_wheel: 1 };

/**
 * What becomes of each part of the source. A part is "<node>|<material>";
 * a triangle goes to the first rule whose pattern fits its part and whose
 * test, if any, fits the triangle's middle (in the source's own frame:
 * metres, y up, nose toward +z, the driver on +x).
 */
const RULES = [
  // Never seen from the seat.
  [/^corolla_e180_(wheels|frontlights)_|^Cube\.00/, "drop"],
  [/^corolla_e180_body_(Material\.00[35]|klosz|invisible_dark)_/, "drop"],
  [/_invisible_dark_/, "drop"],
  // The footrest left of the clutch in a left-hand-drive car, which
  // turning over would leave by the door; a right-hand-drive car's clutch
  // is on the left instead.
  [/^corolla_e180_interior1_plastic1_/, "drop"],
  // What the learner works. The maker's badge on the hub comes off with
  // the rest of Toyota's marks (the author asks it).
  [/^corolla_e180_steering_wheel_plastic1_/, "drop"],
  [/^corolla_e180_steering_wheel_/, "wheel"],
  [/^corolla_e180_dashboard_(plastic1|speaker)_/, "pedals"],
  // The dials: the rev counter's needle (at rest a little over 1), the
  // speedometer's (at rest on 0), and their faces with the fuel and heat
  // needles, which stay put.
  [/^corolla_e180_dashboard\.002_Material\.016_/, "revs"],
  [/^corolla_e180_dashboard_Material\.016_/, "needle", ([x, y]) => x > 0.266 && y > 0.86],
  [/^corolla_e180_dashboard(\.002)?_Material\.016_/, "face"],
  [/^corolla_e180_dashboard\.002_/, "face"],
  [/^corolla_e180_dashboard_(M_dashboard\.001|smal_screen)_/, "face"],
  // The mirrors' glass.
  [/^corolla_e180_interior1_miror_/, "mirror_rear"],
  [/^corolla_e180_body_miror_/, "mirror_glass"],
  // The driver's seat and belt.
  [/^corolla_e180_furniture_(seat_fabric|dark_plastic_grainy|leather)_/, "seat", ([x, , z]) => x > 0.1 && z > -0.55],
  [/^corolla_e180_interior1_belts_/, "belt", ([x, , z]) => x > 0.35 && z > -0.55],
  // The windows.
  [/^corolla_e180_windows_/, "glass"],
  // Everything else inside, and the bonnet and pillars through the glass.
  [/^corolla_e180_(interior1|interior_front|furniture|dashboard|body)/, "cabin"],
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
    throw new Error(`${FROM}: expected one .glb or .gltf, found ${found.length}`);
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
  // bright and something beside it is dark. (The Volvo's light leather is
  // bright too, but has no dark beside it but at its edges, and an edge
  // makes a long patch, passed over below.)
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

/** Which of the source's parts slide across instead of being turned over. */
const SLID = new Set(["wheel", "pedals"]);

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

/** Splits a part into its pieces, each sorted by a test on its box. */
function sortPieces(part, sorter) {
  const out = new Map();
  for (const starts of pieces(part.positions)) {
    const box = boxOf(starts.flatMap((i) => part.positions.slice(i, i + 3)));
    const as = sorter(box);
    const list = out.get(as) ?? [];
    list.push(...starts);
    out.set(as, list);
  }
  return [...out.entries()].map(([as, starts]) => pick(part, starts, as));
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
  const buffer = scratch.getRoot().listBuffers()[0] ?? scratch.createBuffer();
  const acc = (type, array) =>
    scratch.createAccessor().setType(type).setArray(array).setBuffer(buffer);
  const prim = scratch.createPrimitive();
  prim.setAttribute("POSITION", acc("VEC3", flat(part.positions, 3)));
  if (part.uvs) prim.setAttribute("TEXCOORD_0", acc("VEC2", flat(part.uvs, 2)));
  if (part.normals)
    prim.setAttribute("NORMAL", acc("VEC3", flat(part.normals, 3)));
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
  const out = {
    ...part,
    positions: [],
    uvs: uv ? [] : null,
    normals: nor ? [] : null,
  };
  const count = idx ? idx.getCount() : pos.getCount();
  for (let k = 0; k < count; k++) {
    const v = idx ? idx.getScalar(k) : k;
    out.positions.push(pos.getElement(v, []));
    if (uv) out.uvs.push(uv.getElement(v, []));
    if (nor) out.normals.push(nor.getElement(v, []));
  }
  for (const a of prim.listAttributes()) a.dispose();
  idx?.dispose();
  prim.dispose();
  return out;
}

const keepOf = (name) => KEEP.find(([pattern]) => pattern.test(name))[1];

async function read() {
  const file = sourceFile();
  const { parts: all } = await readParts(file);
  const ground = all
    .filter((p) => /^Tire/.test(p.name))
    .reduce(
      (m, p) => p.positions.reduce((n, q) => Math.min(n, q[1]), m),
      Infinity,
    );
  const parts = all.flatMap(splitPart).filter((p) => p.as !== "drop");
  const of = (as) => parts.filter((p) => p.as === as);
  for (const as of ["cabin", "wheel", "stalks", "pedals", "seat", "belt"]) {
    if (!of(as).length) throw new Error(`no ${as} parts: check the rules`);
  }
  // The steering column's middle, across the car: what slides is moved
  // from one side of it to the other.
  const columnX = boxOf(of("wheel").flatMap((p) => p.positions)).mid[0];
  const carZ = boxOf(all.flatMap((p) => p.positions)).mid[2];
  return { file, parts, ground, columnX, carZ };
}

/**
 * The cabin as the app has it, from the source's parts: turned to face
 * down -z, turned over to right-hand drive (or slid, `SLID`), the ground
 * at y = 0.
 */
function place({ parts, ground, columnX, carZ }) {
  const slide = 2 * columnX;
  const inked = new Map();
  const out = parts.map((part) => {
    const slid = SLID.has(part.as);
    // Turned half round about y (nose to -z), then, unless it slides,
    // turned over across the car: x stays, z changes sign.
    const at = slid
      ? ([x, y, z]) => [slide - x, y - ground, carZ - z]
      : ([x, y, z]) => [x, y - ground, carZ - z];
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
  return { parts: out, inked };
}

async function build(tierName, tier, source) {
  const { parts, inked } = source;
  const scratch = new Document();
  scratch.createBuffer();
  const of = (as) => parts.filter((p) => p.as === as);

  // ---- what moves ----
  const pedals = of("pedals").flatMap((p) =>
    // The accelerator is the narrow one on the right (+x).
    sortPieces(p, (box) =>
      box.mid[0] > columnX(parts) ? "pedal_accel" : "pedal_brake",
    ),
  );
  const stalks = of("stalks").flatMap((p) =>
    // The indicators are on the right of the column (+x), as in Japan.
    sortPieces(p, (box) =>
      box.mid[0] > columnX(parts) ? "stalk_indicator" : "stalk_wiper",
    ),
  );
  const seatParts = of("seat").flatMap((p) =>
    sortPieces(p, (box) =>
      box.min[1] > 0.95
        ? "headrest"
        : box.max[1] > 0.75 && box.mid[2] > -0.05
          ? "seat_back"
          : "seat",
    ),
  );

  // ---- the document ----
  const doc = new Document();
  doc.createExtension(EXTTextureWebP);
  const buffer = doc.createBuffer();
  const scene = doc.createScene("cabin");
  const root = doc.createNode("cabin-root");
  scene.addChild(root);

  const textures = new Map();
  const textureCopy = async (texture, key, size, quality, lettered) => {
    if (!texture) return null;
    const id = `${key}|${size}`;
    if (!textures.has(id)) {
      const bytes = lettered
        ? await unmirrorLabels(texture.getImage(), lettered)
        : texture.getImage();
      const image = await sharp(bytes)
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
  const tint = doc
    .createMaterial("glass")
    .setBaseColorFactor([0.06, 0.08, 0.09, 0.16])
    .setAlphaMode("BLEND")
    .setMetallicFactor(0)
    .setRoughnessFactor(0.05);
  const materials = new Map();
  const ownMaterial = async (source) => {
    if (source?.getName() === "Glass") return tint;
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
        const lettered = inked.get(source);
        const colour = await textureCopy(
          source.getBaseColorTexture(),
          `${name}-colour`,
          tier.texture,
          84,
          lettered,
        );
        if (colour) m.setBaseColorTexture(colour);
        if (tierName === "high") {
          const bumps = await textureCopy(
            source.getNormalTexture(),
            `${name}-bumps`,
            tier.texture / 2,
            90,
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
          tier.texture / 2,
          84,
        );
        if (glow) m.setEmissiveTexture(glow);
      }
      materials.set(key, m);
    }
    return materials.get(key);
  };

  const accessor = (type, array) =>
    doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
  function primitive(positions, uvs, normals, material) {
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
    if (uvs && textured)
      prim.setAttribute("TEXCOORD_0", accessor("VEC2", flat(uvs, 2)));
    if (normals)
      prim.setAttribute("NORMAL", accessor("VEC3", flat(normals, 3)));
    weldPrimitive(prim);
    return prim;
  }
  /** A mesh of parts, one primitive a material, lightened part by part. */
  async function meshOf(name, list, frame, keep) {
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
      mesh.addPrimitive(
        primitive(
          frame ? positions.map((p) => frame.local(p)) : positions,
          uvs,
          frame && normals ? normals.map((n) => frame.turned(n)) : normals,
          await ownMaterial(source),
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
  /**
   * A part that moves: a bare node where it pivots, facing the way it
   * moves about, and its shape in a node under that. `parent` is a pivot
   * it rides on (a headrest on the seat's back, the back on the seat).
   */
  async function pivot(name, list, frame, { parent, keep } = {}) {
    const mesh = await meshOf(name, list, frame, keep);
    const at = doc.createNode(name).setRotation(frame.q);
    const over = parent?.getExtras().origin ?? [0, 0, 0];
    at.setTranslation(sub(frame.origin, over)).setExtras({
      origin: frame.origin,
    });
    at.addChild(doc.createNode(`${name}_shape`).setMesh(mesh));
    (parent ?? root).addChild(at);
    return at;
  }
  const points = (list) => list.flatMap((p) => p.positions);
  const named = (list, as) => list.filter((p) => p.as === as);
  const anchors = {};

  // The steering wheel turns about its column: the flat its rim lies in.
  const toDriver = (normal) => (normal[2] < 0 ? normal.map((v) => -v) : normal);
  const wheelPoints = points(of("wheel"));
  const rim = planeOf(wheelPoints);
  const rimBox = boxOf(wheelPoints);
  const column = toDriver(rim.normal);
  const hubOff = dot(sub(rimBox.mid, rim.mid), column);
  const hub = sub(rimBox.mid, scale(column, hubOff));
  const wheelTurn = facing(column);
  await pivot(
    "wheel",
    of("wheel"),
    {
      origin: hub,
      q: wheelTurn.q,
      local: (p) => wheelTurn.local(p, hub),
      turned: wheelTurn.turned,
    },
    { keep: KEEP.find(([p]) => p.test("SteeringWheel"))[1] },
  );

  // The pedals: the brake hangs from a hinge at the top of its arm, the
  // accelerator stands on one at the floor. Both turn about x.
  for (const name of ["pedal_brake", "pedal_accel"]) {
    const list = named(pedals, name);
    const box = boxOf(points(list));
    const hinge = name === "pedal_brake" ? box.max[1] : box.min[1];
    const near = points(list).filter((p) => Math.abs(p[1] - hinge) < 0.02);
    const z = near.reduce((s, p) => s + p[2], 0) / near.length;
    await pivot(name, list, straight([box.mid[0], hinge, z]), { keep: 0.3 });
    if (name === "pedal_brake") anchors.clutch = [box.mid[0] - 0.13, hinge, z];
  }

  // The stalks turn where they meet the column.
  for (const name of ["stalk_indicator", "stalk_wiper"]) {
    const list = named(stalks, name);
    const box = boxOf(points(list));
    const inner = name === "stalk_indicator" ? box.min[0] : box.max[0];
    await pivot(name, list, straight([inner, box.mid[1], box.mid[2]]));
  }

  // The automatic's selector stands on the console.
  const selector = of("selector");
  if (selector.length) {
    const box = boxOf(points(selector));
    const foot = [box.mid[0], box.min[1], box.mid[2]];
    await pivot("selector", selector, straight(foot), { keep: 0.3 });
    anchors.shifter = foot;
    // The handbrake goes on the console behind the selector, where the
    // console's top is.
    const behind = foot[2] + 0.24;
    const top = points(of("cabin").filter((p) => /^CenterConsole/.test(p.name)))
      .filter(
        (p) =>
          Math.abs(p[0] - foot[0]) < 0.04 && Math.abs(p[2] - behind) < 0.04,
      )
      .reduce((m, p) => Math.max(m, p[1]), foot[1]);
    anchors.handbrake = [foot[0], top, behind];
  }

  // The driver's seat slides on its runners; its back leans about the
  // bottom of the back; the headrest rides up and down on the back.
  const seatBox = boxOf(points(named(seatParts, "seat")));
  const seat = await pivot(
    "seat",
    named(seatParts, "seat"),
    straight([seatBox.mid[0], seatBox.min[1], seatBox.mid[2]]),
  );
  const backBox = boxOf(points(named(seatParts, "seat_back")));
  const back = await pivot(
    "seat_back",
    named(seatParts, "seat_back"),
    straight([backBox.mid[0], backBox.min[1] + 0.06, backBox.max[2] - 0.05]),
    { parent: seat },
  );
  const headBox = boxOf(points(named(seatParts, "headrest")));
  await pivot(
    "headrest",
    named(seatParts, "headrest"),
    straight([headBox.mid[0], headBox.min[1], headBox.mid[2]]),
    { parent: back },
  );

  // The driver's belt, hanging from its loop on the pillar.
  const beltBox = boxOf(points(of("belt")));
  await pivot(
    "belt",
    of("belt"),
    straight([beltBox.mid[0], beltBox.max[1], beltBox.mid[2]]),
    { keep: 0.3 },
  );

  // The rear-view mirror hangs from the screen's top.
  const rearBox = boxOf(points(of("mirror_rear")));
  await pivot(
    "mirror_rear",
    of("mirror_rear"),
    straight([rearBox.mid[0], rearBox.max[1], rearBox.mid[2]]),
    { keep: 0.3 },
  );

  // The door mirrors' glass, each facing the way it looks.
  for (const [name, test] of [
    ["mirror_left", (x) => x < 0],
    ["mirror_right", (x) => x > 0],
  ]) {
    const list = of("mirror_glass").flatMap(
      (p) => divide(p, ([x]) => test(x))[0],
    );
    const glass = points(list);
    if (!glass.length) continue;
    const mid = boxOf(glass).mid;
    const face = facing(toDriver(planeOf(glass).normal));
    await pivot(
      name,
      list,
      {
        origin: mid,
        q: face.q,
        local: (p) => face.local(p, mid),
        turned: face.turned,
      },
      { keep: 1 },
    );
  }

  // The screens the app draws on, as they are.
  for (const name of ["cluster", "screen"]) {
    const list = of(name);
    if (!list.length) continue;
    const node = doc
      .createNode(name)
      .setMesh(await meshOf(name, list, null, 1));
    root.addChild(node);
  }

  // Where the parts made in code go.
  for (const [name, at] of Object.entries(anchors)) {
    root.addChild(
      doc.createNode(`anchor_${name}`).setTranslation(round(at, 4)),
    );
  }

  root.addChild(
    doc
      .createNode("glass")
      .setMesh(await meshOf("glass", of("glass"), null, 1)),
  );
  root.addChild(
    doc
      .createNode("cabin")
      .setMesh(await meshOf("cabin", [...of("cabin"), ...of("back")])),
  );

  // The driver's eyes: in front of the headrest, at its middle's height.
  const eye = [headBox.mid[0], headBox.mid[1] - 0.06, headBox.min[2] - 0.08];
  root.setExtras({ eye: round(eye) });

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
  for (const node of doc.getRoot().listNodes()) {
    const { origin, ...rest } = node.getExtras();
    if (origin) node.setExtras(rest);
  }
  await doc.transform(
    prune(),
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
    eye: root.getExtras().eye,
    anchors: Object.fromEntries(
      Object.entries(anchors).map(([k, v]) => [k, round(v)]),
    ),
  });
  if (kb > tier.budgetKb)
    overBudget.push(
      `${tierName}: ${Math.round(kb)} kB is over its ${tier.budgetKb} kB budget`,
    );
  return name;
}

/** The steering column's middle, across the car, once placed. */
function columnX(parts) {
  return boxOf(
    parts.filter((p) => p.as === "wheel").flatMap((p) => p.positions),
  ).mid[0];
}

/** Tiers that came out too heavy: said after both are written. */
const overBudget = [];
const source = await read();
const placed = place(source);
mkdirSync(OUT, { recursive: true });
for (const old of readdirSync(OUT)) {
  if (/^cabin(-low)?\.[0-9a-f]+\.glb$/.test(old)) rmSync(path.join(OUT, old));
}
const files = {};
for (const [tierName, tier] of Object.entries(TIERS)) {
  files[tierName] =
    `/assets/lesson/cabin/${await build(tierName, tier, placed)}`;
}
writeFileSync(
  GEN,
  `// Written by scripts/build-cockpit.mjs (npm run build:cockpit). Do not edit.

/** The cabin's built files, by quality tier. */
export const CABIN_FILES = ${JSON.stringify(files, null, 2)} as const;
`,
);
console.log(`Wrote ${path.relative(ROOT, GEN)}`);
if (overBudget.length) throw new Error(overBudget.join("\n"));
