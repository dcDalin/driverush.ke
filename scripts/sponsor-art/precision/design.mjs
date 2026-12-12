/**
 * Precision Automotive's cars: an exclusive livery for DriveRush's first
 * paid promotion (owner, 2026-12-12). Precision is a garage, tuner and
 * service centre in Nairobi (Karen and Kilimani; precisionkenya.com), a
 * company, not a driving school. It runs no fleet to copy, so this is a wrap
 * drawn in their brand, from their logo (reference-logo.jpg, site-logo.svg).
 *
 * The body is WHITE: black cars read badly on the board (owner, 2026-12-12:
 * "we don't want black vehicles"). Black is kept to the lettering and the
 * ruler.
 *
 * The idea (owner asked for something more creative, 2026-12-12): their P
 * is built from the faces of a cube on an isometric grid, so the car is
 * built from cubes. Over the tail a field of cubes (the old "tumbling
 * blocks" tiling, each cube a red top and two pale sides, kept light so it
 * never outshouts the name: owner, 2026-12-12) breaks apart toward the
 * front, the cubes shrinking and thinning to red outlines, as if the car
 * were being machined into shape. Along each
 * sill runs a caliper's scale, ticks every 5 cm: precision, measured.
 *
 * The lockup (the P, PRECISION over AUTOMOTIV) sits on the front door with
 * their website, precisionkenya.com, under it, and on the back; the P
 * icon alone on the bonnet. The roof stays plain: real cars carry no livery
 * up there (owner, 2026-12-12). The van and the lorry carry the same on their tall sides.
 *
 * Their cars would have no roof board, so this design draws none (no
 * `topBoard`, no `TOP_BOARD`), and no classroom art: a promotion wears a
 * car only. The P is drawn from its corners (below); the words are traced
 * from their logo (trace.mjs): their face is their own. The website is set
 * in Michroma, a wide technical face close to their wordmark's feel.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { aspectOf, line, pathOf } from "../lib.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** Their colours, off their logo (the red sampled from reference-logo.jpg). */
export const COLORS = {
  white: "#f7f7f4",
  red: "#e8322f",
  black: "#141414",
  // The cubes' two lit sides: pale, so the field stays behind the lettering.
  blush: "#f4a9a6",
  mist: "#dcdcd8",
};

const URL_FONT = "Michroma-Regular.ttf";
const WEBSITE = "precisionkenya.com";
const URL_TRACKING = 0.04;

// ---- the P -----------------------------------------------------------------------------

/**
 * The P on its isometric grid, measured off reference-logo.jpg: x in steps
 * of √3, y in steps of 1 (so every slanted edge is 30 degrees). The black
 * bowl with its rhombus counter left open, and the red stem under it.
 */
const R3 = Math.sqrt(3);
const P_BLACK = [
  [-1, 1],
  [0, 0],
  [2, 2],
  [2, 4],
  [1, 5],
  [0, 4],
  [1, 3],
  [0, 2],
  [-1, 3],
];
const P_RED = [
  [-1, 3],
  [0, 4],
  [0, 6],
  [-1, 7],
];
/** The P's box in grid units: 3√3 wide, 7 high. */
const P_W = 3 * R3;
const P_H = 7;

/**
 * The P fitted in a pixel box, centred. `outline` lays a white edge under
 * it, so the black still reads on a dark page (the logo file).
 */
function mark(box, { outline = 0 } = {}) {
  const s = Math.min(box.w / P_W, box.h / P_H);
  const x0 = box.x + (box.w - P_W * s) / 2;
  const y0 = box.y + (box.h - P_H * s) / 2;
  const poly = (pts) =>
    `${pts
      .map(
        ([gx, gy], i) =>
          `${i ? "L" : "M"}${(x0 + (gx + 1) * R3 * s).toFixed(1)} ${(y0 + gy * s).toFixed(1)}`,
      )
      .join("")}Z`;
  // The white edge fills the open counter too (P_BLACK without it).
  const edge = outline
    ? `<g fill="#ffffff" stroke="#ffffff" stroke-width="${(outline * s).toFixed(1)}" stroke-linejoin="round"><path d="${poly([...P_BLACK.slice(0, 5), [0, 4], [-1, 3]])}"/><path d="${poly(P_RED)}"/></g>`
    : "";
  return `${edge}<path d="${poly(P_BLACK)}" fill="${COLORS.black}" fill-rule="evenodd"/><path d="${poly(P_RED)}" fill="${COLORS.red}"/>`;
}

// ---- the traced words ------------------------------------------------------------------

const traced = readFileSync(path.join(HERE, "precision.svg"), "utf8");
const part = (name) =>
  new RegExp(`<g id="${name}"[\\s\\S]*?</g>`).exec(traced)[0];
const boxAttr = (name) => {
  const [x, y, w, h] = new RegExp(`data-${name}="([^"]+)"`)
    .exec(traced)[1]
    .split(" ")
    .map(Number);
  return { x, y, w, h };
};
const WORD_PATH = part("word");
const SUB_PATH = part("sub");
const WORD = boxAttr("word");
const SUB = boxAttr("sub");

/** Something of the traced picture, its box `src`, fitted into `dst` (pixels). */
function place(body, src, dst, align = "centre") {
  const s = Math.min(dst.w / src.w, dst.h / src.h);
  const w = src.w * s;
  const x = align === "left" ? dst.x : dst.x + (dst.w - w) / 2;
  const y = dst.y + (dst.h - src.h * s) / 2;
  return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s.toFixed(5)}) translate(${-src.x} ${-src.y})">${body}</g>`;
}

/**
 * PRECISION over AUTOMOTIV, as their logo sets them (AUTOMOTIV centred
 * under the word, about a third of its height).
 */
const WORD_A = WORD.w / WORD.h;
const SUB_H = 0.36; // AUTOMOTIV's height, per PRECISION's
const SUB_GAP = 0.38;
const BLOCK_H = 1 + SUB_GAP + SUB_H;
function words(x, y, H, fill = COLORS.black) {
  const wh = H / BLOCK_H; // PRECISION's height
  const ww = WORD_A * wh;
  return [
    place(`<g fill="${fill}">${WORD_PATH}</g>`, WORD, { x, y, w: ww, h: wh }),
    place(`<g fill="${fill}">${SUB_PATH}</g>`, SUB, {
      x,
      y: y + wh * (1 + SUB_GAP),
      w: ww,
      h: SUB_H * wh,
    }),
  ].join("");
}

/** The lockup's proportions, per unit of the P's height. */
const ROW = { markW: P_W / P_H, blockH: 0.58, gap: 0.22 };
ROW.blockW = (WORD_A / BLOCK_H) * ROW.blockH;
ROW.aspect = ROW.markW + ROW.gap + ROW.blockW;

/**
 * The lockup in a row: the P, then the words beside it, their block 58% of
 * the P's height and centred on it; fitted in a pixel box and centred,
 * never stretched.
 */
function rowLockup(box, fill = COLORS.black) {
  const H = Math.min(box.h, box.w / ROW.aspect);
  const x = box.x + (box.w - ROW.aspect * H) / 2;
  const y = box.y + (box.h - H) / 2;
  return [
    mark({ x, y, w: ROW.markW * H, h: H }),
    words(
      x + (ROW.markW + ROW.gap) * H,
      y + (H - ROW.blockH * H) / 2,
      ROW.blockH * H,
      fill,
    ),
  ].join("");
}

/** The website in a pixel box, centred, never stretched. */
function website(fonts, box, fill = COLORS.black) {
  const font = fonts[URL_FONT];
  const a = aspectOf(font, WEBSITE, URL_TRACKING);
  const height = Math.min(box.h, box.w / a);
  const x = box.x + (box.w - height * a) / 2;
  const y = box.y + (box.h - height) / 2;
  return `<path d="${line(font, WEBSITE, { x, y, height, tracking: URL_TRACKING })}" fill="${fill}"/>`;
}

/**
 * The lockup with the website under it, a red rule between, fitted in a
 * pixel box: the rule and the website run the lockup's width.
 */
function lockupWithSite(fonts, box) {
  const urlA = aspectOf(fonts[URL_FONT], WEBSITE, URL_TRACKING);
  // Per unit of the P's height: the lockup, a gap, the rule, a gap, the site.
  const siteH = ROW.aspect / urlA;
  const total = 1 + 0.16 + 0.035 + 0.14 + siteH;
  const H = Math.min(box.h / total, box.w / ROW.aspect);
  const w = ROW.aspect * H;
  const x = box.x + (box.w - w) / 2;
  const y = box.y + (box.h - total * H) / 2;
  const ruleY = y + 1.16 * H;
  return [
    rowLockup({ x, y, w, h: H }),
    `<rect x="${x.toFixed(1)}" y="${ruleY.toFixed(1)}" width="${w.toFixed(1)}" height="${(0.035 * H).toFixed(1)}" fill="${COLORS.red}"/>`,
    website(fonts, { x, y: ruleY + 0.175 * H, w, h: siteH * H }),
  ].join("");
}

/** The side lockup's proportions, per unit of the P's height. */
const SIDE = { markW: P_W / P_H, gap: 0.2, word: 0.42 };
SIDE.colW = WORD_A * SIDE.word;
SIDE.aspect = SIDE.markW + SIDE.gap + SIDE.colW;

/**
 * The lockup for a car's side, as large as the doors allow: the P the full
 * height, PRECISION beside it nearly half as tall, AUTOMOTIV centred under
 * the word, a red rule, and the website under that. Fitted in a pixel box
 * and centred, never stretched.
 */
function sideLockup(fonts, box) {
  const H = Math.min(box.h, box.w / SIDE.aspect);
  const x = box.x + (box.w - SIDE.aspect * H) / 2;
  const y = box.y + (box.h - H) / 2;
  const cx = x + (SIDE.markW + SIDE.gap) * H;
  const colW = SIDE.colW * H;
  const wh = SIDE.word * H;
  const fill = COLORS.black;
  return [
    mark({ x, y, w: SIDE.markW * H, h: H }),
    place(`<g fill="${fill}">${WORD_PATH}</g>`, WORD, {
      x: cx,
      y: y + 0.03 * H,
      w: colW,
      h: wh,
    }),
    place(`<g fill="${fill}">${SUB_PATH}</g>`, SUB, {
      x: cx,
      y: y + 0.52 * H,
      w: colW,
      h: 0.12 * H,
    }),
    `<rect x="${cx.toFixed(1)}" y="${(y + 0.72 * H).toFixed(1)}" width="${colW.toFixed(1)}" height="${(0.025 * H).toFixed(1)}" fill="${COLORS.red}"/>`,
    website(fonts, { x: cx, y: y + 0.8 * H, w: colW, h: 0.17 * H }),
  ].join("");
}

/** The side banner: the P its full height, PRECISION beside it nearly as tall. */
const BANNER = { markW: P_W / P_H, gap: 0.3, word: 0.84 };
BANNER.aspect = BANNER.markW + BANNER.gap + WORD_A * BANNER.word;

function banner(box) {
  const H = Math.min(box.h, box.w / BANNER.aspect);
  const x = box.x + (box.w - BANNER.aspect * H) / 2;
  const y = box.y + (box.h - H) / 2;
  const wh = BANNER.word * H;
  return [
    mark({ x, y, w: BANNER.markW * H, h: H }),
    place(`<g fill="${COLORS.black}">${WORD_PATH}</g>`, WORD, {
      x: x + (BANNER.markW + BANNER.gap) * H,
      y: y + (H - wh) / 2,
      w: WORD_A * wh,
      h: wh,
    }),
  ].join("");
}

/**
 * Under the banner: AUTOMOTIV, a red rule, and the website, as wide as the
 * box allows. Its aspect (width per height) is `siteAspect(fonts)`.
 */
const SITE_LINE = 0.5; // the website's height, per the block's
function siteAspect(fonts) {
  return aspectOf(fonts[URL_FONT], WEBSITE, URL_TRACKING) * SITE_LINE;
}
function siteBlock(fonts, box) {
  const a = siteAspect(fonts);
  const H = Math.min(box.h, box.w / a);
  const w = a * H;
  const x = box.x + (box.w - w) / 2;
  const y = box.y + (box.h - H) / 2;
  return [
    place(`<g fill="${COLORS.black}">${SUB_PATH}</g>`, SUB, {
      x,
      y,
      w,
      h: 0.24 * H,
    }),
    `<rect x="${x.toFixed(1)}" y="${(y + 0.36 * H).toFixed(1)}" width="${w.toFixed(1)}" height="${(0.04 * H).toFixed(1)}" fill="${COLORS.red}"/>`,
    website(fonts, { x, y: y + (1 - SITE_LINE) * H, w, h: SITE_LINE * H }),
  ].join("");
}

/**
 * Whether a cell of a side's paint map takes lettering: clear paint, or a
 * short gap in it (a door handle, at most `gap` cells along the row, clear
 * on both ends), which real wraps letter straight across. A long run (a
 * moulding, a window) never does.
 */
function letterable(m, i, j, gap = 4) {
  const row = m.rows[j];
  if (!row || i < 0 || i >= row.length) return false;
  if (row[i] === "1") return true;
  let l = i;
  while (l >= 0 && row[l] !== "1") l--;
  let r = i;
  while (r < row.length && row[r] !== "1") r++;
  return l >= 0 && r < row.length && r - l - 1 <= gap;
}

/**
 * The band of a side, between `zA` and `zB` and from `yA` up to `yB`, that
 * a lockup of `aspect` (width per height) reads largest in, on both sides
 * alike: every band of rows is tried, and the longest run of letterable
 * columns through it. Trimmed by `inset`.
 */
function bestZone(k, zA, zB, yA, yB, aspect, inset = 0.02) {
  const maps = ["left", "right"].map((v) => k.L.map[v]);
  const m = maps[0];
  const i0 = Math.ceil((zA - m.a0) / m.cell);
  const i1 = Math.floor((zB - m.a0) / m.cell);
  const j0 = Math.ceil((yA - m.y0) / m.cell);
  const j1 = Math.floor((yB - m.y0) / m.cell);
  const ok = (i, j) =>
    maps.every((mm) => {
      const z = m.a0 + (i + 0.5) * m.cell;
      return letterable(mm, Math.floor((z - mm.a0) / mm.cell), j);
    });
  let best = null;
  let bestH = 0;
  for (let a = j0; a < j1; a++) {
    for (let b = j1; b > a + 2; b--) {
      let run = 0;
      for (let i = i0; i <= i1; i++) {
        let clear = i < i1;
        for (let j = a; clear && j < b; j++) clear = ok(i, j);
        if (clear) {
          run++;
          continue;
        }
        if (run) {
          const h = (b - a) * m.cell - 2 * inset;
          const w = run * m.cell - 2 * inset;
          const H = Math.min(h, w / aspect);
          if (H > bestH) {
            bestH = H;
            best = {
              z0: m.a0 + (i - run) * m.cell + inset,
              z1: m.a0 + i * m.cell - inset,
              y0: m.y0 + a * m.cell + inset,
              y1: m.y0 + b * m.cell - inset,
            };
          }
        }
        run = 0;
      }
    }
  }
  return best;
}

// ---- the cubes -------------------------------------------------------------------------

/** A small seeded random, so every build draws the same cubes. */
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * One cube on the isometric grid, its middle at (z, y) in side space, `a`
 * its edge: a red top and two pale sides. `outline`: its
 * edges alone, in red.
 */
function cube(z, y, a, { outline = false } = {}) {
  const w = (a * R3) / 2;
  const top = [z, y + a];
  const ur = [z + w, y + a / 2];
  const lr = [z + w, y - a / 2];
  const bot = [z, y - a];
  const ll = [z - w, y - a / 2];
  const ul = [z - w, y + a / 2];
  const mid = [z, y];
  const d = (pts, closed = true) => pathOf(pts, closed);
  const c = COLORS;
  if (outline) {
    const s = `fill="none" stroke="${c.red}" stroke-width="${(a * 0.1).toFixed(4)}" stroke-linejoin="round"`;
    return `<path d="${d([top, ur, lr, bot, ll, ul])}" ${s}/><path d="${d([ul, mid, ur], false)}" ${s}/><path d="${d([mid, bot], false)}" ${s}/>`;
  }
  return [
    `<path d="${d([top, ur, mid, ul])}" fill="${c.red}"/>`,
    `<path d="${d([ul, mid, bot, ll])}" fill="${c.blush}"/>`,
    `<path d="${d([mid, ur, lr, bot])}" fill="${c.mist}"/>`,
  ].join("");
}

/**
 * The cube field in side space: the tumbling-blocks tiling between `y0`
 * and `y1`, solid from `zFull` to `zEnd` (the tail), breaking apart toward
 * `zStart`: fewer cubes, smaller, then only outlines. `a` is a cube's edge.
 */
function cubeField({ zStart, zFull, zEnd, y0, y1, a = 0.085, seed = 7 }) {
  const rand = seeded(seed);
  const w = (a * R3) / 2;
  const rowStep = 1.5 * a;
  const out = [];
  const rows = Math.floor((y1 - y0 - 2 * a) / rowStep) + 1;
  for (let r = 0; r < rows; r++) {
    const y = y0 + a + r * rowStep;
    const shift = r % 2 ? w : 0;
    for (let z = zEnd + 2 * w - shift; z > zStart - 2 * w; z -= 2 * w) {
      const t = Math.min(1, Math.max(0, (z - zStart) / (zFull - zStart)));
      const roll = rand();
      const roll2 = rand();
      if (t >= 1) {
        out.push(cube(z, y, a));
        continue;
      }
      if (z < zStart) continue;
      // Thinning out toward the front: fewer, smaller, then hollow.
      if (roll > t ** 0.8 * 0.9 + 0.1) continue;
      const scale = 0.35 + 0.65 * t ** 0.7;
      const hollow = roll2 > 0.25 + t * 0.9;
      out.push(cube(z, y, a * scale, { outline: hollow }));
    }
  }
  return out.join("");
}

// ---- the ruler -------------------------------------------------------------------------

/**
 * A caliper's scale along the sill from `z0` to `z1` at `y` (side space): a
 * red rail, black ticks every 5 cm, longer every 25 cm, longest every metre.
 */
function ruler(z0, z1, y) {
  const c = COLORS;
  const rect = (a0, b0, a1, b1, fill) =>
    `<path d="${pathOf(
      [
        [a0, b0],
        [a1, b0],
        [a1, b1],
        [a0, b1],
      ],
      true,
    )}" fill="${fill}"/>`;
  const out = [rect(z0, y, z1, y + 0.012, c.red)];
  const step = 0.05;
  for (let n = Math.ceil(z0 / step); n * step <= z1 + 1e-6; n++) {
    const z = n * step;
    const len = n % 20 === 0 ? 0.075 : n % 5 === 0 ? 0.05 : 0.028;
    const tw = n % 5 === 0 ? 0.009 : 0.006;
    out.push(rect(z - tw / 2, y + 0.012, z + tw / 2, y + 0.012 + len, c.black));
  }
  return out.join("");
}

// ---- the vehicles ----------------------------------------------------------------------

export default function precision({ k, fonts }) {
  return k.kind === "lorry" ? lorry(k, fonts) : car(k, fonts);
}

function car(k, fonts) {
  const { L, box } = k;
  const c = COLORS;
  const far = 9;
  const van = k.kind === "van";
  const white = k.rect(-far, -far, far, far, c.white);

  // The ruler between the wheel arches, low on the doors.
  const rulerY = L.sill + 0.035;
  const rz0 = L.wheels.front.z + L.wheels.front.r + 0.08;
  const rz1 = L.wheels.rear.z - L.wheels.rear.r - 0.08;
  const rulerTop = rulerY + 0.1;

  // PRECISION runs the length of the side on the band it reads largest in
  // (above the wheel arches, or the doors between them), and
  // AUTOMOTIV with the website goes on the doors under it (owner,
  // 2026-12-12: the logos must read from the side, spanning its length).
  // The cubes keep to the rear quarter, under the word.
  // Below the windows: the van's paint map counts its sliding window as
  // panel, so its lettering stops at the belt too.
  const top0 = L.belt - 0.02;
  const dA = Math.max(L.door.z0, L.wheels.front.z + L.wheels.front.r) + 0.03;
  const dB =
    Math.min(
      van ? L.door.z1 + 0.6 : L.door.z1,
      L.wheels.rear.z - L.wheels.rear.r,
    ) - 0.03;
  const sa = siteAspect(fonts);
  const heightOf = (r, aspect) =>
    r ? Math.min(r.y1 - r.y0, (r.z1 - r.z0) / aspect) : 0;

  // The word and the website are placed together: for each height the side
  // could split at, the word on the clear band above it along the whole
  // side, the website block on the doors below it; the split whose word
  // reads largest wins, the website counting half.
  const place2 = (y0) => {
    let best = { name: null, site: null, score: 0 };
    for (let split = y0 + 0.1; split < top0 - 0.12; split += 0.025) {
      const n = bestZone(
        k,
        box.zmin + 0.15,
        box.zmax - 0.15,
        split + 0.03,
        top0,
        BANNER.aspect,
      );
      const w = bestZone(k, dA, dB, y0, split, sa);
      const score = heightOf(n, BANNER.aspect) + 0.5 * heightOf(w, sa);
      if (score > best.score) best = { name: n, site: w, score };
    }
    return best;
  };
  // Where a moulding leaves the doors no room above the ruler, the website
  // takes the ruler's place.
  let placed = place2(rulerTop + 0.015);
  let withRuler = true;
  if (!placed.site) {
    placed = place2(L.sill + 0.03);
    withRuler = false;
  }
  const { name, site } = placed;
  const textZ1 = site ? site.z1 + 0.02 : dB;

  const field = cubeField({
    zStart: textZ1 + 0.04,
    zFull: textZ1 + (van ? 0.45 : 0.3),
    zEnd: name && name.z1 < box.zmax - 0.3 ? name.z1 + 0.06 : box.zmax,
    y0: rulerTop + 0.01,
    y1: name && name.z1 > textZ1 ? name.y0 - 0.025 : top0,
    a: van ? 0.1 : 0.07,
    seed: k.kind.length * 31 + 7,
  });
  // Behind the word, the cubes rise the full height of the rear quarter.
  const behind =
    name && name.z1 < box.zmax - 0.3
      ? cubeField({
          zStart: name.z1 + 0.06,
          zFull: name.z1 + 0.3,
          zEnd: box.zmax,
          y0: rulerTop + 0.01,
          y1: van ? box.ymax - 0.08 : top0 + 0.01,
          a: van ? 0.1 : 0.07,
          seed: k.kind.length * 17 + 3,
        })
      : "";
  const foot = k.rect(-far, -far, far, L.sill, c.red);

  const sides = ["left", "right"]
    .map((view) =>
      k.inView(
        view,
        white +
          foot +
          field +
          behind +
          (withRuler ? ruler(rz0, rz1, rulerY) : ""),
      ),
    )
    .join("");

  // The banner and the website block, on both sides.
  const art = [];
  for (const view of ["left", "right"]) {
    if (name) {
      const b = k.boxPx(view, name.z0, name.y1, name.z1, name.y0);
      art.push(k.pixels(view, banner(b)));
    }
    if (site) {
      const b = k.boxPx(view, site.z0, site.y1, site.z1, site.y0);
      art.push(k.pixels(view, siteBlock(fonts, b)));
    }
  }

  // The ends: white, a red foot under a thin black line.
  const ends = (y) =>
    white +
    k.rect(-far, -far, far, y, c.red) +
    k.rect(-far, y + 0.02, far, y + 0.035, c.black);

  // The top: the P alone on the bonnet, the roof plain white. Real cars
  // carry no livery on the roof (owner, 2026-12-12: the icon on the hood is
  // fine, just the icon).
  const top = [k.inView("top", white)];
  const bonnet = L.bonnet;
  if (bonnet.z1 - bonnet.z0 > 0.4) {
    top.push(
      k.onTopWith(
        {
          z0: bonnet.z0 + 0.12,
          z1: bonnet.z1 - 0.12,
          x0: bonnet.x0 + 0.2,
          x1: bonnet.x1 - 0.2,
        },
        (b) => mark(k.cap(b, 0.42 * k.scale("top"))),
      ),
    );
  }

  return {
    defs: "",
    body: [
      sides,
      k.inView("front", ends(L.sill + 0.06)),
      k.inView("back", ends(L.sill + 0.08)),
      ...art,
      ...top,
      backArt(k, fonts),
    ].join("\n"),
  };
}

/**
 * The lorry: a white cab, its foot red; a white box with the ruler along its
 * rail, the cube field solid over its back and breaking up toward the cab,
 * the lockup and website large on its front half; its roof plain. The box's
 * rear doors take no paint.
 */
function lorry(k, fonts) {
  const L = k.L;
  const c = COLORS;
  const far = 9;
  const cab = L.cab;
  const load = L.load;
  const white = k.rect(-far, -far, far, far, c.white);
  const len = load.z1 - load.z0;

  const textZ0 = load.z0 + 0.2;
  const textZ1 = load.z0 + len * 0.6;
  const rulerY = load.rail + 0.03;
  const field = cubeField({
    zStart: textZ1 + 0.25,
    zFull: load.z0 + len * 0.72,
    zEnd: load.z1,
    y0: rulerY + 0.14,
    y1: load.y1 - 0.06,
    a: 0.13,
    seed: 41,
  });
  const cabFoot =
    k.rect(-far, -far, cab.z1, cab.sill + 0.14, c.red) +
    k.rect(-far, cab.sill + 0.17, cab.z1, cab.sill + 0.2, c.black);
  const side =
    white + cabFoot + field + ruler(load.z0 + 0.1, load.z1 - 0.1, rulerY);

  const art = ["left", "right"].map((view) => {
    const s = k.scale(view);
    const b = k.boxPx(view, textZ0, load.y1 - 0.15, textZ1, rulerY + 0.2);
    return k.pixels(view, sideLockup(fonts, k.cap(b, 1.1 * s)));
  });
  const front =
    white +
    k.rect(-far, -far, far, cab.sill + 0.14, c.red) +
    k.rect(-far, cab.sill + 0.17, far, cab.sill + 0.2, c.black);

  const top = [k.inView("top", white)];

  return {
    defs: "",
    body: [
      k.inView("left", side),
      k.inView("right", side),
      k.inView("front", front),
      k.inView("back", white),
      ...art,
      ...top,
    ].join("\n"),
  };
}

/**
 * The lockup and website across the boot or tailgate, on the largest clear
 * white between the lamps, the plate and the window (the P at most 24 cm
 * with the website, so the P itself about 15 cm).
 */
function backArt(k, fonts) {
  const { L, box } = k;
  const r = k.clearRect(
    "back",
    box.xmin,
    box.xmax,
    L.sill + 0.16,
    L.belt + 0.05,
  );
  if (!r || r.y1 - r.y0 < 0.1 || r.z1 - r.z0 < 0.4) return "";
  const b = k.boxPx("back", r.z0, r.y1, r.z1, r.y0);
  const s = k.scale("back");
  const capped = k.cap(b, 0.24 * s);
  const w = Math.min(capped.w, 1.0 * s);
  return k.pixels(
    "back",
    lockupWithSite(fonts, { ...capped, x: capped.x + (capped.w - w) / 2, w }),
  );
}

// ---- the logo --------------------------------------------------------------------------

/**
 * The P alone on clear, with a thin white edge so its black reads on a dark
 * page. The credits print the name beside it, and the scene's chip sets it
 * on the white paint colour.
 */
export function logo() {
  const h = 512;
  const pad = 28;
  const w = Math.round((P_W / P_H) * (h - 2 * pad)) + 2 * pad;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    ${mark({ x: pad, y: pad, w: w - 2 * pad, h: h - 2 * pad }, { outline: 0.5 })}
  </svg>`;
}
