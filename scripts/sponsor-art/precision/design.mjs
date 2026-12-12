/**
 * Precision Automotive's cars: an exclusive livery for DriveRush's first
 * paid promotion (owner, 2026-12-12). Precision is a garage and service
 * centre in Nairobi (Karen and Kilimani; precisionkenya.com), a company, not
 * a driving school. It runs no fleet to copy, so this is a wrap drawn in
 * their brand, from their logo (reference-logo.jpg, site-logo.svg).
 *
 * Their logo is black, red and white, but the body is WHITE: black cars
 * read badly on the board (owner, 2026-12-12: "we don't want black
 * vehicles"). Black is kept to the lettering, the P and one pinstripe.
 *
 * Their P sits on an isometric grid, every edge upright or at 30 degrees,
 * so the paint takes that angle: a red band low along each side, as the
 * P's red stem, kicks up at 30 degrees over the rear quarter, a black
 * pinstripe riding its edge. The lockup (the P, PRECISION over AUTOMOTIV)
 * sits in black on the doors above it, the P alone on the bonnet, the
 * stacked logo across the roof for the board's camera, and the lockup small
 * on the back. The van carries the lockup large on its tall side; the lorry
 * on its box.
 *
 * Their cars would have no roof board, so this design draws none (no
 * `topBoard`, no `TOP_BOARD`), and no classroom art: a promotion wears a
 * car only. The P is drawn from its corners (below); the words are traced
 * from their logo (trace.mjs): their face is their own.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { pathOf } from "../lib.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** Their colours, off their logo (the red sampled from reference-logo.jpg). */
export const COLORS = {
  white: "#f7f7f4",
  red: "#e8322f",
  black: "#111111",
};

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
 * under the word, about a third of its height), per unit of the block's
 * height: returns its width per unit and a drawer.
 */
const WORD_A = WORD.w / WORD.h;
const SUB_H = 0.36; // AUTOMOTIV's height, per PRECISION's
const SUB_GAP = 0.38;
const BLOCK_H = 1 + SUB_GAP + SUB_H;
function words(x, y, H, fill = COLORS.black) {
  const wh = H / BLOCK_H; // PRECISION's height
  const ww = WORD_A * wh;
  const sh = SUB_H * wh;
  return [
    place(`<g fill="${fill}">${WORD_PATH}</g>`, WORD, {
      x,
      y,
      w: ww,
      h: wh,
    }),
    place(`<g fill="${fill}">${SUB_PATH}</g>`, SUB, {
      x,
      y: y + wh * (1 + SUB_GAP),
      w: ww,
      h: sh,
    }),
  ].join("");
}

/**
 * The lockup in a row: the P, then the words beside it, their block 58% of
 * the P's height and centred on it; fitted in a pixel box and centred,
 * never stretched.
 */
function rowLockup(box, fill = COLORS.black) {
  const markW = P_W / P_H; // per unit of the P's height
  const blockH = 0.58;
  const blockW = (WORD_A / BLOCK_H) * blockH;
  const gap = 0.22;
  const aspect = markW + gap + blockW;
  const H = Math.min(box.h, box.w / aspect);
  const x = box.x + (box.w - aspect * H) / 2;
  const y = box.y + (box.h - H) / 2;
  return [
    mark({ x, y, w: markW * H, h: H }),
    words(x + (markW + gap) * H, y + (H - blockH * H) / 2, blockH * H, fill),
  ].join("");
}

/** The logo stacked: the P over PRECISION over AUTOMOTIV. */
function stacked(box) {
  const markH = 1; // per unit of the P's height
  const wordsW = 2.6; // the words' block width, per P height
  const wordsH = (wordsW / WORD_A) * BLOCK_H;
  const gap = 0.16;
  const totalH = markH + gap + wordsH;
  const H = Math.min(box.h / totalH, box.w / wordsW);
  const y = box.y + (box.h - totalH * H) / 2;
  const cx = box.x + box.w / 2;
  return [
    mark({ x: cx - box.w / 2, y, w: box.w, h: markH * H }),
    words(cx - (wordsW * H) / 2, y + (markH + gap) * H, wordsH * H),
  ].join("");
}

// ---- the band --------------------------------------------------------------------------

const TAN30 = Math.tan(Math.PI / 6);

/**
 * The band's top edge: flat at `yFront` up to `kick`, then climbing at 30
 * degrees to `yRear`, then flat again. In metres of side space.
 */
function edge({ kick, yFront, yRear }) {
  return (z) => Math.min(yRear, yFront + Math.max(0, z - kick) * TAN30);
}

/**
 * The red band on both sides, from `z0` (nose end) to `z1` (tail end):
 * below its top edge everything is red. A black pinstripe rides the edge,
 * a gap above it, along its whole length.
 */
function band(k, shape, { bottom = -9, stripe = 0.03, open = true } = {}) {
  const c = COLORS;
  const { z0, z1, kick, yFront, yRear } = shape;
  const topAt = edge(shape);
  const far = 9;
  // The edge's corners: where it kicks up and where it levels off.
  const level = Math.min(z1, kick + (yRear - yFront) / TAN30);
  const knees = [z0, kick, level, z1].filter(
    (z, i, all) => z >= z0 && z <= z1 && all.indexOf(z) === i,
  );
  const top = knees.map((z) => [z, topAt(z)]);
  const nose = open ? z0 - far : z0;
  const red = [
    [nose, yFront],
    ...top,
    [z1 + far, topAt(z1)],
    [z1 + far, bottom],
    [nose, bottom],
  ];
  const gap = stripe * 0.9;
  const lift = (dy) => [
    [nose, yFront + dy],
    ...top.map(([z, y]) => [z, y + dy]),
    [z1 + far, topAt(z1) + dy],
  ];
  const lower = lift(gap);
  const upper = lift(gap + stripe);
  const pin = [...lower, ...upper.reverse()];

  return ["left", "right"]
    .map((view) =>
      k.inView(
        view,
        `<path d="${pathOf(red, true)}" fill="${c.red}"/><path d="${pathOf(pin, true)}" fill="${c.black}"/>`,
      ),
    )
    .join("");
}

// ---- the vehicles ----------------------------------------------------------------------

export default function precision({ k }) {
  return k.kind === "lorry" ? lorry(k) : car(k);
}

function car(k) {
  const { L, box } = k;
  const c = COLORS;
  const far = 9;
  const van = k.kind === "van";
  const white = k.rect(-far, -far, far, far, c.white);
  // Low under the doors, kicking up at 30 degrees from the back door's
  // trailing edge to under the window line.
  const yFront = L.sill + 0.09;
  const shape = {
    z0: box.zmin,
    z1: box.zmax,
    yFront,
    yRear: L.belt - 0.07,
    kick: van ? L.wheels.rear.z - 0.6 : L.door.z1 - 0.12,
  };
  const topAt = edge(shape);
  const stripeTop = (z) => topAt(z) + 0.03 * 1.9;

  // The ends: white, the front bumper's foot red with its pinstripe, the
  // back's bumper red as the band ends.
  const foot = (y) =>
    k.rect(-far, -far, far, y, c.red) +
    k.rect(-far, y + 0.027, far, y + 0.057, c.black);
  const front = white + foot(yFront);
  const back = white + foot(L.sill + 0.12);

  // The lockup across the doors, on the largest clear white over the band
  // (a moulding or a handle can split it): the P up to 26 cm.
  const doorArt = [];
  if (!van) {
    const doorEnd = Math.min(L.door.z1, shape.kick + 0.05);
    const doors = k.clearRect(
      "both",
      L.door.z0 + 0.04,
      doorEnd,
      stripeTop(doorEnd) + 0.04,
      L.belt - 0.02,
      { inset: 0.03 },
    );
    if (doors) {
      for (const view of ["left", "right"]) {
        const b = k.boxPx(view, doors.z0, doors.y1, doors.z1, doors.y0);
        doorArt.push(k.pixels(view, rowLockup(k.cap(b, 0.26 * k.scale(view)))));
      }
    }
  }
  // A van: the lockup large on the tall blank side behind the cab's windows.
  if (van) {
    // Between the cab's door and where the band kicks up, from over the
    // pinstripe to under the roof.
    const zEnd = shape.kick + 0.25;
    const panel = k.clearRect(
      "both",
      L.door.z0,
      zEnd,
      stripeTop(zEnd) + 0.06,
      box.ymax - 0.12,
      { inset: 0.05 },
    );
    if (panel && panel.y1 - panel.y0 > 0.2) {
      for (const view of ["left", "right"]) {
        const b = k.boxPx(view, panel.z0, panel.y1, panel.z1, panel.y0);
        doorArt.push(k.pixels(view, rowLockup(k.cap(b, 0.42 * k.scale(view)))));
      }
    }
  }

  // The top: the P on the bonnet, the stacked logo on the roof, both
  // upright as the car drives away.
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
        (b) => mark(k.cap(b, 0.5 * k.scale("top"))),
      ),
    );
  }
  const roof = L.roof;
  top.push(
    k.onTopWith(
      {
        z0: roof.z0 + (van ? 0.5 : 0.15),
        z1: roof.z1 - (van ? 0.5 : 0.15),
        // Kept off the roof's curved edges, so the word stays flat.
        x0: roof.x0 + 0.32,
        x1: roof.x1 - 0.32,
      },
      (b) => stacked(k.cap(b, (van ? 1.2 : 0.95) * k.scale("top"))),
    ),
  );

  return {
    defs: "",
    body: [
      k.inView("left", white),
      k.inView("right", white),
      band(k, shape),
      k.inView("front", front),
      k.inView("back", back),
      ...doorArt,
      ...top,
      backLockup(k),
    ].join("\n"),
  };
}

/**
 * The lorry: a white cab with its foot red, and a white box with the band
 * along it from the drop-side rail at the nose, kicking up toward the tail,
 * the lockup large on the white over it (the P about 70 cm) and the stacked
 * logo on the box's roof. The box's rear doors take no paint.
 */
function lorry(k) {
  const { L, box } = k;
  const c = COLORS;
  const far = 9;
  const cab = L.cab;
  const load = L.load;
  const white = k.rect(-far, -far, far, far, c.white);
  const shape = {
    z0: load.z0 - 0.02,
    z1: load.z1,
    yFront: load.rail,
    yRear: load.y0 + (load.y1 - load.y0) * 0.55,
    kick: load.z0 + (load.z1 - load.z0) * 0.62,
  };
  const topAt = edge(shape);

  const cabFoot =
    k.rect(-far, -far, cab.z1, cab.sill + 0.14, c.red) +
    k.rect(-far, cab.sill + 0.17, cab.z1, cab.sill + 0.21, c.black);
  const side = white + cabFoot;
  const front =
    white +
    k.rect(-far, -far, far, cab.sill + 0.14, c.red) +
    k.rect(-far, cab.sill + 0.17, far, cab.sill + 0.21, c.black);

  const art = ["left", "right"].map((view) => {
    const s = k.scale(view);
    const zA = load.z0 + 0.25;
    const zB = shape.kick + 0.1;
    const yLow = topAt(zB) + 0.18;
    const b = k.boxPx(view, zA, load.y1 - 0.15, zB, yLow);
    return k.pixels(view, rowLockup(k.cap(b, 0.7 * s)));
  });

  const top = [
    k.inView("top", white),
    k.onTopWith(
      {
        z0: load.z0 + 0.5,
        z1: load.z1 - 0.5,
        x0: box.xmin + 0.2,
        x1: box.xmax - 0.2,
      },
      (b) => stacked(k.cap(b, 1.4 * k.scale("top"))),
    ),
  ];

  return {
    defs: "",
    body: [
      k.inView("left", side),
      k.inView("right", side),
      band(k, shape, { bottom: load.y0 - 0.02, stripe: 0.05, open: false }),
      k.inView("front", front),
      k.inView("back", white),
      ...art,
      ...top,
    ].join("\n"),
  };
}

/**
 * The lockup small across the boot or tailgate, on the largest clear white
 * between the lamps, the plate and the window (the P at most 18 cm).
 */
function backLockup(k) {
  const { L, box } = k;
  const r = k.clearRect(
    "back",
    box.xmin,
    box.xmax,
    L.sill + 0.2,
    L.belt + 0.05,
  );
  if (!r || r.y1 - r.y0 < 0.08 || r.z1 - r.z0 < 0.4) return "";
  const b = k.boxPx("back", r.z0, r.y1, r.z1, r.y0);
  const capped = k.cap(b, 0.18 * k.scale("back"));
  const w = Math.min(capped.w, 1.0 * k.scale("back"));
  return k.pixels(
    "back",
    rowLockup({ ...capped, x: capped.x + (capped.w - w) / 2, w }),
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
