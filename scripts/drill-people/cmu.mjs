/**
 * Reads the CMU Graphics Lab motion capture database's ASF (skeleton) and
 * AMC (motion) files (mocap.cs.cmu.edu; free to use, may be included in
 * products, not resold as data) and turns a take into what the drill's arm
 * rig (`app/components/theory-drill/arm-signal-rig.ts`) is driven by: per
 * frame, where each arm's upper arm, forearm and hand point and which way
 * each palm faces, in the body frame [forward, up, right] of the hips, and
 * how the trunk and head turn. Real people's motion, so the drill's officer
 * moves like one (owner, 2026-12-13).
 *
 * Forward kinematics as the CMU documentation gives it: a bone's rotation
 * is parent * C * M * C^-1, C from its `axis`, M from the frame's degrees of
 * freedom; it ends `length` along its `direction` from its parent's end.
 */
import { readFileSync } from "node:fs";

const RAD = Math.PI / 180;

// ---- 3x3 matrices, row-major arrays --------------------------------------------
const mul = (a, b) => {
  const o = new Array(9).fill(0);
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 3; c++)
      for (let k = 0; k < 3; k++) o[r * 3 + c] += a[r * 3 + k] * b[k * 3 + c];
  return o;
};
const T = (a) => [a[0], a[3], a[6], a[1], a[4], a[7], a[2], a[5], a[8]];
const apply = (m, v) => [
  m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
  m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
  m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
];
const rx = (a) => [
  1,
  0,
  0,
  0,
  Math.cos(a),
  -Math.sin(a),
  0,
  Math.sin(a),
  Math.cos(a),
];
const ry = (a) => [
  Math.cos(a),
  0,
  Math.sin(a),
  0,
  1,
  0,
  -Math.sin(a),
  0,
  Math.cos(a),
];
const rz = (a) => [
  Math.cos(a),
  -Math.sin(a),
  0,
  Math.sin(a),
  Math.cos(a),
  0,
  0,
  0,
  1,
];
const I = [1, 0, 0, 0, 1, 0, 0, 0, 1];

/** Rotations applied in `order` (e.g. "XYZ": X first), in fixed axes. */
function euler(values, order) {
  let m = I;
  for (let i = 0; i < order.length; i++) {
    const a = (values[i] ?? 0) * RAD;
    const r = order[i] === "X" ? rx(a) : order[i] === "Y" ? ry(a) : rz(a);
    m = mul(r, m);
  }
  return m;
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const norm = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

// ---- files ---------------------------------------------------------------------

export function readAsf(file) {
  const lines = readFileSync(file, "utf8").split(/\r?\n/);
  const bones = {
    root: { name: "root", dof: [], children: [], dir: [0, 0, 0], length: 0 },
  };
  let section = "";
  let bone = null;
  let rootOrder = ["TX", "TY", "TZ", "RX", "RY", "RZ"];
  let rootAxis = "XYZ";
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    if (line.startsWith(":")) {
      section = line.split(/\s+/)[0];
      continue;
    }
    const parts = line.split(/\s+/);
    if (section === ":root") {
      if (parts[0] === "order") rootOrder = parts.slice(1);
      if (parts[0] === "axis") rootAxis = parts[1];
    } else if (section === ":bonedata") {
      if (parts[0] === "begin") bone = { dof: [], children: [] };
      else if (parts[0] === "end") {
        bones[bone.name] = bone;
        bone = null;
      } else if (parts[0] === "name") bone.name = parts[1];
      else if (parts[0] === "direction")
        bone.dir = parts.slice(1, 4).map(Number);
      else if (parts[0] === "length") bone.length = Number(parts[1]);
      else if (parts[0] === "axis") {
        bone.C = euler(parts.slice(1, 4).map(Number), parts[4]);
      } else if (parts[0] === "dof") bone.dof = parts.slice(1);
    } else if (section === ":hierarchy") {
      if (parts[0] === "begin" || parts[0] === "end") continue;
      const [parent, ...kids] = parts;
      for (const k of kids) {
        bones[parent].children.push(k);
        bones[k].parent = parent;
      }
    }
  }
  bones.root.C = I;
  bones.root.rootOrder = rootOrder;
  bones.root.rootAxis = rootAxis;
  return bones;
}

export function readAmc(file) {
  const frames = [];
  let frame = null;
  for (const raw of readFileSync(file, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#") || line.startsWith(":")) continue;
    if (/^\d+$/.test(line)) {
      frame = {};
      frames.push(frame);
      continue;
    }
    const [name, ...v] = line.split(/\s+/);
    frame[name] = v.map(Number);
  }
  return frames;
}

/** Every bone's end position and rotation, for one frame. */
export function pose(bones, frame) {
  const out = {};
  const root = bones.root;
  const rv = frame.root ?? [0, 0, 0, 0, 0, 0];
  const pos = [0, 0, 0];
  const rot = [0, 0, 0];
  root.rootOrder.forEach((k, i) => {
    const axis = "XYZ".indexOf(k[1]);
    if (k[0] === "T") pos[axis] = rv[i];
    else rot[axis] = rv[i];
  });
  const rootOrderR = root.rootOrder
    .filter((k) => k[0] === "R")
    .map((k) => k[1])
    .join("");
  const R0 = euler(
    rootOrderR.split("").map((a) => rot["XYZ".indexOf(a)]),
    rootOrderR,
  );
  out.root = { pos, R: R0 };
  const walk = (name) => {
    const b = bones[name];
    for (const kid of b.children) {
      const k = bones[kid];
      const v = frame[kid] ?? [];
      const vals = { rx: 0, ry: 0, rz: 0 };
      k.dof.forEach((d, i) => (vals[d] = v[i] ?? 0));
      const order = k.dof.map((d) => d[1].toUpperCase()).join("") || "XYZ";
      const M = euler(
        order.split("").map((a) => vals[`r${a.toLowerCase()}`]),
        order,
      );
      const R = mul(out[name].R, mul(k.C, mul(M, T(k.C))));
      out[kid] = {
        R,
        pos: add(out[name].pos, scale(apply(R, k.dir), k.length)),
      };
      walk(kid);
    }
  };
  walk("root");
  return out;
}

// ---- the body frame and the rig's numbers -------------------------------------------

const UP = [0, 1, 0];

/** A direction in the hips' frame: [forward, up, right]. */
function inFrame(v, f, r) {
  return [dot(v, f), dot(v, UP), dot(v, r)];
}

const yawOf = (v, f, r) => Math.atan2(dot(v, r), dot(v, f));

/** The rig's numbers for one posed frame. */
export function rigFrame(p) {
  // CMU stands Y up; the person's right is from the left hip to the right.
  const right = norm([
    p.rhipjoint.pos[0] - p.lhipjoint.pos[0],
    0,
    p.rhipjoint.pos[2] - p.lhipjoint.pos[2],
  ]);
  const forward = norm(cross(UP, right));
  const arm = (s) => {
    const shoulder = p[`${s}clavicle`].pos;
    const elbow = p[`${s}humerus`].pos;
    const wrist = p[`${s}radius`].pos;
    const hand = p[`${s}hand`].pos;
    const fingers = p[`${s}fingers`]?.pos ?? hand;
    const thumb = p[`${s}thumb`]?.pos ?? hand;
    const along = norm(sub(fingers, wrist));
    let th = sub(thumb, wrist);
    th = norm(sub(th, scale(along, dot(th, along))));
    // Palm: a right hand pointing ahead, thumb up, has its palm to the left.
    const palm = scale(norm(cross(along, th)), s === "r" ? -1 : 1);
    return {
      upper: inFrame(norm(sub(elbow, shoulder)), forward, right),
      fore: inFrame(norm(sub(wrist, elbow)), forward, right),
      hand: inFrame(norm(sub(fingers, wrist)), forward, right),
      palm: inFrame(palm, forward, right),
    };
  };
  // The trunk: the shoulders' line against the hips'; its lean from upright.
  const shoulders = norm(sub(p.rclavicle.pos, p.lclavicle.pos));
  const chestF = norm(cross(UP, [shoulders[0], 0, shoulders[2]]));
  const spine = norm(sub(p.thorax.pos, p.lowerback.pos));
  // The face: the head bone's rotation applied to the rest pose's front (+z).
  const face = norm(apply(p.head.R, [0, 0, 1]));
  const leg = (s) => ({
    thigh: inFrame(
      norm(sub(p[`${s}femur`].pos, p[`${s}hipjoint`].pos)),
      forward,
      right,
    ),
    calf: inFrame(
      norm(sub(p[`${s}tibia`].pos, p[`${s}femur`].pos)),
      forward,
      right,
    ),
    foot: inFrame(
      norm(sub(p[`${s}foot`].pos, p[`${s}tibia`].pos)),
      forward,
      right,
    ),
  });
  return {
    R: arm("r"),
    L: arm("l"),
    legs: { R: leg("r"), L: leg("l") },
    look: {
      twist: yawOf(chestF, forward, right),
      lean: Math.atan2(dot(spine, forward), dot(spine, UP)),
      headYaw: yawOf(face, chestF, cross(chestF, UP)),
      headPitch: Math.asin(Math.max(-1, Math.min(1, face[1]))),
    },
    // For drawing.
    points: p,
    forward,
    right,
  };
}

/** A take's frames for the rig, at `fps` (CMU captures at 120). */
export function readTake(asf, amc, fps = 30) {
  const bones = readAsf(asf);
  const frames = readAmc(amc);
  const step = Math.round(120 / fps);
  const out = [];
  for (let i = 0; i < frames.length; i += step)
    out.push(rigFrame(pose(bones, frames[i])));
  return out;
}
