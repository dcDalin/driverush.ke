/**
 * For models drawn back to back: some downloads (SketchUp's, by way of
 * Collada) hold every face twice, the same triangle once each way round, so
 * it shows from both sides. The build welds such a pair into one sheet that
 * is neither inside nor out, and thinning it tears holes in it (a bonnet
 * opens round its scoop, a bed side loses triangles). Most of the pairs face
 * into the car, where nobody looks.
 *
 * `hiddenFaces` looks at the model from all round and above, the way the
 * board's cameras do, and gives a rule test that is true for every triangle
 * that never shows its front: the inner copy of each pair, and whatever is
 * shut inside the bodywork (an engine under the bonnet, the back of a lamp).
 * Put it first in a car's rules, as `[/./, "drop", hidden]`.
 *
 * A wheel turns, so what is hidden of it now (the tread under the arch, the
 * bottom of the rim) shows a moment later: the wheels (`wheels`, a test of a
 * triangle's part and middle) are looked at on their own, from all round,
 * under the road too.
 *
 * It reads the download itself, the first time the test is asked, the same
 * way the build does (`--from`, or ~/Downloads/board-cars/<dir>/), and knows
 * each triangle by its middle, in the order the build reads them. Parts the
 * car drops anyway are left out of the view, and the parts it names as
 * see-through (a lamp's clear lens) hide nothing. The windows do hide what is
 * behind them: the board tints them dark and the cabin is left empty, so the
 * inside of the shell is not kept for being seen through the glass.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";

/** How finely the model is looked at: pixels across its longest side. */
const SIZE = 1024;
/** Ways round it, spread evenly over the half above the road. */
const VIEWS = 160;
/**
 * A triangle this close (in the model's own units, as a share of its
 * length) to the nearest surface where it sits still counts as seen: it is
 * part of that surface, too small to have won a pixel of its own.
 */
const NEAR = 0.0015;
/** A face turned further than this from the camera (the cosine) is seen edge on. */
const GLANCE = 0.2;
/**
 * Of a pair back to back, the copy seen less than this share of the other is
 * left out: the outside is the one seen. A thin part seen from both sides (a
 * mud flap, an aerial) keeps both.
 */
const SHARE = 0.2;

function sourceFile(dir) {
  const argv = process.argv.slice(2);
  const at = argv.indexOf("--from");
  const from =
    at >= 0 ? argv[at + 1] : path.join(os.homedir(), "Downloads", "board-cars");
  const base = path.join(from, dir);
  if (!existsSync(base))
    throw new Error(`Missing ${base}: download the model first`);
  const found = [];
  for (const name of readdirSync(base)) {
    const full = path.join(base, name);
    if (statSync(full).isDirectory()) {
      for (const inner of readdirSync(full)) {
        if (inner.endsWith(".glb")) found.push(path.join(full, inner));
      }
    } else if (name.endsWith(".glb")) found.push(full);
  }
  if (found.length !== 1) {
    throw new Error(`${base}: expected one .glb, found ${found.length}`);
  }
  return found[0];
}

// ---- reading the .glb (plain, uncompressed, as Sketchfab gives it) ----------

const multiply4 = (a, b) => {
  const out = new Array(16).fill(0);
  for (let c = 0; c < 4; c += 1) {
    for (let r = 0; r < 4; r += 1) {
      for (let k = 0; k < 4; k += 1)
        out[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
    }
  }
  return out;
};

function localMatrix(node) {
  if (node.matrix) return node.matrix;
  const [x, y, z, w] = node.rotation ?? [0, 0, 0, 1];
  const [sx, sy, sz] = node.scale ?? [1, 1, 1];
  const [tx, ty, tz] = node.translation ?? [0, 0, 0];
  return [
    (1 - 2 * (y * y + z * z)) * sx,
    2 * (x * y + z * w) * sx,
    2 * (x * z - y * w) * sx,
    0,
    2 * (x * y - z * w) * sy,
    (1 - 2 * (x * x + z * z)) * sy,
    2 * (y * z + x * w) * sy,
    0,
    2 * (x * z + y * w) * sz,
    2 * (y * z - x * w) * sz,
    (1 - 2 * (x * x + y * y)) * sz,
    0,
    tx,
    ty,
    tz,
    1,
  ];
}

const SIZES = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const ARRAYS = {
  5121: Uint8Array,
  5123: Uint16Array,
  5125: Uint32Array,
  5126: Float32Array,
};

/** An accessor's values as a flat list. */
function accessorOf(json, bin, index) {
  const a = json.accessors[index];
  const view = json.bufferViews[a.bufferView];
  const Type = ARRAYS[a.componentType];
  const size = SIZES[a.type];
  const stride = view.byteStride ?? size * Type.BYTES_PER_ELEMENT;
  const start = bin.byteOffset + (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
  const data = new DataView(bin.buffer);
  const out = new Array(a.count * size);
  for (let i = 0; i < a.count; i += 1) {
    for (let k = 0; k < size; k += 1) {
      const at = start + i * stride + k * Type.BYTES_PER_ELEMENT;
      out[i * size + k] =
        a.componentType === 5126
          ? data.getFloat32(at, true)
          : a.componentType === 5125
            ? data.getUint32(at, true)
            : a.componentType === 5123
              ? data.getUint16(at, true)
              : data.getUint8(at);
    }
  }
  return out;
}

const TURNS = {
  "-z": ([x, y, z]) => [x, y, z],
  "+z": ([x, y, z]) => [-x, y, -z],
  "+x": ([x, y, z]) => [z, y, -x],
  "-x": ([x, y, z]) => [-z, y, x],
};

/**
 * Every triangle as the build reads it: corners in the scene's frame, the
 * car's turn applied, a mirrored node's put the right way round; with its
 * part's name and whether it can be seen through (`clear`).
 */
function readTriangles(file, nose, seeThrough) {
  const glb = readFileSync(file);
  const jsonLength = glb.readUInt32LE(12);
  const json = JSON.parse(glb.subarray(20, 20 + jsonLength).toString("utf8"));
  const binAt = 20 + jsonLength;
  const bin = new Uint8Array(
    glb.buffer,
    glb.byteOffset + binAt + 8,
    glb.readUInt32LE(binAt),
  );
  const turn = TURNS[nose];
  const triangles = [];
  const visit = (index, parent) => {
    const node = json.nodes[index];
    const m = multiply4(parent, localMatrix(node));
    if (node.mesh !== undefined) {
      const flip =
        m[0] * (m[5] * m[10] - m[6] * m[9]) -
          m[4] * (m[1] * m[10] - m[2] * m[9]) +
          m[8] * (m[1] * m[6] - m[2] * m[5]) <
        0;
      for (const prim of json.meshes[node.mesh].primitives) {
        if ((prim.mode ?? 4) !== 4) continue;
        const material = json.materials?.[prim.material] ?? {};
        const name = `${node.name ?? ""}|${material.name ?? ""}`;
        const clear = seeThrough.test(name);
        const pos = accessorOf(json, bin, prim.attributes.POSITION);
        const idx =
          prim.indices !== undefined
            ? accessorOf(json, bin, prim.indices)
            : pos.map((_, i) => i).slice(0, pos.length / 3);
        const at = (v) => {
          const [x, y, z] = [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]];
          return turn([
            m[0] * x + m[4] * y + m[8] * z + m[12],
            m[1] * x + m[5] * y + m[9] * z + m[13],
            m[2] * x + m[6] * y + m[10] * z + m[14],
          ]);
        };
        for (let k = 0; k < idx.length; k += 3) {
          const order = flip ? [0, 2, 1] : [0, 1, 2];
          triangles.push({
            name,
            clear,
            p: order.map((o) => at(idx[k + o])),
          });
        }
      }
    }
    for (const child of node.children ?? []) visit(child, m);
  };
  const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  for (const root of json.scenes[json.scene ?? 0].nodes) visit(root, identity);
  return triangles;
}

// ---- looking ------------------------------------------------------------------

/**
 * Directions spread evenly over the half of the sky above the road, or with
 * `below` all the way round.
 */
function directions(count, below = false) {
  const out = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  const from = below ? -1 : 0.02;
  for (let i = 0; i < count; i += 1) {
    const y = from + ((1 - from) * (i + 0.5)) / count;
    const r = Math.sqrt(1 - y * y);
    out.push([Math.cos(golden * i) * r, y, Math.sin(golden * i) * r]);
  }
  return out;
}

/**
 * For each triangle, how much of its front is seen: pixels, over every view
 * that looks at it squarely enough to count.
 */
function seenFaces(triangles, below = false, closeBy = NEAR) {
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (const t of triangles) {
    for (const p of t.p) {
      for (let k = 0; k < 3; k += 1) {
        lo[k] = Math.min(lo[k], p[k]);
        hi[k] = Math.max(hi[k], p[k]);
      }
    }
  }
  const centre = lo.map((v, k) => (v + hi[k]) / 2);
  const reach = Math.hypot(...hi.map((v, k) => v - lo[k])) / 2;
  const scale = SIZE / 2 / reach;
  const near = closeBy * reach * 2;
  const normals = triangles.map(({ p: [a, b, c] }) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    return [
      u[1] * w[2] - u[2] * w[1],
      u[2] * w[0] - u[0] * w[2],
      u[0] * w[1] - u[1] * w[0],
    ];
  });
  const seen = new Float64Array(triangles.length);
  const depth = new Float32Array(SIZE * SIZE);
  const screen = triangles.map(() => [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ]);
  for (const d of directions(VIEWS, below)) {
    // Across and up the picture, square to the way we look.
    const across = Math.hypot(d[0], d[2]) > 1e-6 ? [-d[2], 0, d[0]] : [1, 0, 0];
    const al = Math.hypot(...across);
    const u = across.map((v) => v / al);
    const v = [
      d[1] * u[2] - d[2] * u[1],
      d[2] * u[0] - d[0] * u[2],
      d[0] * u[1] - d[1] * u[0],
    ];
    depth.fill(-Infinity);
    const facing = [];
    const square = new Float64Array(triangles.length);
    triangles.forEach((t, i) => {
      const n = normals[i];
      const dot = n[0] * d[0] + n[1] * d[1] + n[2] * d[2];
      if (dot <= 0) return;
      facing.push(i);
      square[i] = dot / (Math.hypot(...n) || 1);
      for (let k = 0; k < 3; k += 1) {
        const q = t.p[k].map((c, j) => c - centre[j]);
        const s = screen[i][k];
        s[0] = SIZE / 2 + (q[0] * u[0] + q[1] * u[1] + q[2] * u[2]) * scale;
        s[1] = SIZE / 2 + (q[0] * v[0] + q[1] * v[1] + q[2] * v[2]) * scale;
        s[2] = q[0] * d[0] + q[1] * d[1] + q[2] * d[2];
      }
    });
    // The nearest solid surface at each pixel.
    for (const i of facing) {
      if (!triangles[i].clear)
        cover(screen[i], (at, z) => {
          if (z > depth[at]) depth[at] = z;
        });
    }
    // Where a facing triangle is that surface, it is seen; seen edge on,
    // through a crack between two panels, it hardly counts.
    for (const i of facing) {
      const weight = square[i] < GLANCE ? 0.05 : 1;
      cover(screen[i], (at, z) => {
        if (z >= depth[at] - near) seen[i] += weight;
      });
    }
  }
  return seen;
}

/** Calls `at` for each pixel a triangle covers, or for its middle if none. */
function cover([a, b, c], at) {
  const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
  const x1 = Math.min(SIZE - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
  const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
  const y1 = Math.min(SIZE - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
  let any = false;
  if (Math.abs(area) > 1e-9) {
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const px = x + 0.5;
        const py = y + 0.5;
        const w0 =
          ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / area;
        const w1 =
          ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / area;
        const w2 = 1 - w0 - w1;
        if (w0 < 0 || w1 < 0 || w2 < 0) continue;
        any = true;
        at(y * SIZE + x, w0 * a[2] + w1 * b[2] + w2 * c[2]);
      }
    }
  }
  if (!any) {
    const x = Math.floor((a[0] + b[0] + c[0]) / 3);
    const y = Math.floor((a[1] + b[1] + c[1]) / 3);
    if (x >= 0 && y >= 0 && x < SIZE && y < SIZE) {
      at(y * SIZE + x, (a[2] + b[2] + c[2]) / 3);
    }
  }
}

// ---- the rule test ------------------------------------------------------------

/** A triangle's middle as a key; the build's own sums may differ in the last bits. */
const keyOf = (mid) => mid.map((v) => Math.round(v * 1000)).join(",");

/**
 * A rule test, true for each triangle never seen, and for the copy of a pair
 * that is seen much less than the other. `dir` and `nose` as in the car's
 * `build`; `dropped` names the parts its rules drop, `seeThrough` the clear
 * ones, `wheels` tells a wheel's triangles. `near` (a share of the model's
 * size, NEAR unless given) is how far under the surface a face still counts
 * as part of it: smaller for a model whose panels have a second skin just
 * inside them. `once` tells, like `wheels`, the triangles the board draws from
 * both sides anyway (glass): of a pair of them, only the copy seen most is kept, as two panes
 * in one place flicker. `least` is how much a face must be seen to stay (in
 * pixels over all the views, 0 unless given): more for a model with a
 * second skin that shows only in glimpses through the gaps between panels.
 */
export function hiddenFaces({
  dir,
  nose,
  dropped,
  seeThrough = /$^/,
  wheels = () => false,
  near = NEAR,
  once = () => false,
  least = 0,
}) {
  let hidden = null;
  const asked = new Map();
  return (mid) => {
    if (!hidden) {
      const all = readTriangles(sourceFile(dir), nose, seeThrough);
      const kept = all.filter((t) => !dropped.test(t.name));
      const middle = (t) =>
        [0, 1, 2].map((k) => (t.p[0][k] + t.p[1][k] + t.p[2][k]) / 3);
      const onWheel = kept.map((t) => wheels(t.name, middle(t)));
      const seen = seenFaces(
        kept.filter((_, i) => !onWheel[i]),
        false,
        near,
      );
      const seenOnWheels = seenFaces(
        kept.filter((_, i) => onWheel[i]),
        true,
        near,
      );
      // Each middle's triangles in the order the build meets them (a pair
      // back to back shares one middle), then which of them to leave out.
      const groups = new Map();
      let body = 0;
      let wheel = 0;
      kept.forEach((t, i) => {
        const key = keyOf(middle(t));
        const list = groups.get(key) ?? [];
        list.push({
          own: onWheel[i] ? seenOnWheels[wheel++] : seen[body++],
          once: once(t.name, middle(t)),
        });
        groups.set(key, list);
      });
      hidden = new Map();
      for (const [key, list] of groups) {
        const most = Math.max(...list.map(({ own }) => own));
        const best = list.findIndex(({ own }) => own === most);
        hidden.set(
          key,
          list.map(
            ({ own, once: alone }, i) =>
              own === 0 ||
              own < least ||
              own < most * SHARE ||
              (alone && list[best].once && i !== best),
          ),
        );
      }
    }
    const key = keyOf(mid);
    const list = hidden.get(key);
    // Not one of ours (a dropped part's, or the build's sums came out
    // differently): kept.
    if (!list) return false;
    const n = asked.get(key) ?? 0;
    asked.set(key, n + 1);
    return list[n % list.length];
  };
}
