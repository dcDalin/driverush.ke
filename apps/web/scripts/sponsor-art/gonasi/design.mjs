/**
 * Gonasi's cars: an exclusive livery for DriveRush's first sponsor, Gonasi,
 * the edtech platform (owner, 2026-12-10). Gonasi is a company, not a
 * driving school, and runs no cars of its own, so there is no real car to
 * copy: this is a wrap drawn in their brand, from their logo alone
 * (logo.jpg, and the dark version, reference-logo-dark.jpg, which sets the
 * body colour).
 *
 * The body is a light cloud white, their logo as it sits on a light page
 * (owner, 2026-12-21: no dark cars on the board; it was their navy). Along
 * each side a coral sweep rises from the front bumper to the window line
 * at the tail, like the arc of their G, with a teal stripe over its rear
 * end, as the teal notch over the G. Their lockup (the G, then "Gonasi" in
 * navy) sits on the doors above it, the G alone on the bonnet, the stacked
 * logo across the roof for the board's camera, and the lockup small on the
 * back. The van carries the lockup large on its tall side; the lorry on
 * its box. The roof board and the classroom stay navy: signs, not paint.
 *
 * Their cars would have no roof board, so this design draws none (no
 * `topBoard`, no `TOP_BOARD`), and no classroom art: a promotion wears a
 * car only. The letters are traced from their logo (trace.mjs), not set:
 * their face is a paid one.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { aspectOf, line, pathOf } from "../lib.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** Their colours, exact off their logo and their site. */
export const COLORS = {
  navy: "#0f172a",
  /** The cars' paint: light, so the board has no dark cars. */
  body: "#f2f4f7",
  coral: "#f74d40",
  teal: "#20c9d0",
  white: "#ffffff",
};

// ---- the traced logo -------------------------------------------------------------------

const traced = readFileSync(path.join(HERE, "gonasi.svg"), "utf8");
const part = (name) =>
  new RegExp(`<g id="${name}"[\\s\\S]*?</g>`).exec(traced)[0];
const boxAttr = (name) => {
  const [x, y, w, h] = new RegExp(`data-${name}="([^"]+)"`)
    .exec(traced)[1]
    .split(" ")
    .map(Number);
  return { x, y, w, h };
};
const CORAL = part("coral");
const TEAL = part("teal");
const NAVY = part("navy");
const MARK = boxAttr("mark");
const WORD = boxAttr("word");

/** Something of the traced picture, its box `src`, fitted into `dst` (pixels). */
function place(body, src, dst, align = "centre") {
  const s = Math.min(dst.w / src.w, dst.h / src.h);
  const w = src.w * s;
  const x = align === "left" ? dst.x : dst.x + (dst.w - w) / 2;
  const y = dst.y + (dst.h - src.h * s) / 2;
  return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s.toFixed(5)}) translate(${-src.x} ${-src.y})">${body}</g>`;
}

/** The G, coral with its teal notch. */
const markBody = () =>
  `<g fill="${COLORS.coral}">${CORAL}</g><g fill="${COLORS.teal}">${TEAL}</g>`;
/** "Gonasi": white on the navy roof board and room, navy on the cars. */
const wordBody = (fill = COLORS.white) => `<g fill="${fill}">${NAVY}</g>`;

/** The G alone, fitted in a pixel box. */
const mark = (box) => place(markBody(), MARK, box);

/**
 * The lockup in a row: the G, then "Gonasi" half its height, a quarter of
 * it apart; fitted in a pixel box and centred, never stretched.
 */
function rowLockup(box, wordFill) {
  const markW = MARK.w / MARK.h; // per unit of the G's height
  const wordH = 0.5;
  const wordW = (WORD.w / WORD.h) * wordH;
  const gap = 0.26;
  const aspect = markW + gap + wordW;
  const H = Math.min(box.h, box.w / aspect);
  const x = box.x + (box.w - aspect * H) / 2;
  const y = box.y + (box.h - H) / 2;
  return [
    mark({ x, y, w: markW * H, h: H }),
    place(
      wordBody(wordFill),
      WORD,
      {
        x: x + (markW + gap) * H,
        // The word's foot on the G's lower third, as a sign writer sets it.
        y: y + H * 0.5 - (wordH * H) / 2 + H * 0.06,
        w: wordW * H,
        h: wordH * H,
      },
      "left",
    ),
  ].join("");
}

/** The logo as they stack it: the G over "Gonasi". */
function stacked(box, wordFill) {
  const all = {
    x: Math.min(MARK.x, WORD.x),
    y: MARK.y,
    w: Math.max(MARK.x + MARK.w, WORD.x + WORD.w) - Math.min(MARK.x, WORD.x),
    h: WORD.y + WORD.h - MARK.y,
  };
  return place(markBody() + wordBody(wordFill), all, box);
}

// ---- the sweep -------------------------------------------------------------------------

/**
 * The sweep's top edge: flat at `yFront` up to `rise`, then climbing to
 * `yRear` at `z1`, slowly at first, as the G's arc. In metres of side space.
 */
function edge({ z1, yFront, yRear, rise }) {
  return (z) => {
    if (z <= rise) return yFront;
    const t = Math.min(1, (z - rise) / (z1 - rise));
    return yFront + (yRear - yFront) * t ** 2;
  };
}

/**
 * The coral sweep on both sides, from `z0` (nose end) to `z1` (tail end):
 * below its top edge (`edge`) everything is coral. A teal stripe follows the
 * edge over its last stretch, a gap above it, its front end cut on the
 * slant of the G's notch.
 */
function sweep(k, shape, { bottom = -9, stripe = 0.045, open = true } = {}) {
  const c = COLORS;
  const { z0, z1, rise } = shape;
  const topAt = edge(shape);
  const steps = 64;
  const far = 9;
  const top = [];
  for (let i = 0; i <= steps; i++) {
    const z = z0 + ((z1 - z0) * i) / steps;
    top.push([z, topAt(z)]);
  }
  // Open at the nose end (it runs on round the front), or cut square there
  // (`open: false`, the lorry's box, so the cab keeps its own paint).
  const nose = open ? z0 - far : z0;
  const coral = [
    [nose, shape.yFront],
    ...top,
    [z1 + far, shape.yRear],
    [z1 + far, bottom],
    [nose, bottom],
  ];

  // The stripe: over the climb's last 55%, `gap` above it, `stripe` thick.
  const gap = stripe * 0.75;
  const from = rise + (z1 - rise) * 0.45;
  const lower = [];
  const upper = [];
  for (let i = 0; i <= steps; i++) {
    const z = from + ((z1 - from) * i) / steps;
    lower.push([z, topAt(z) + gap]);
    upper.push([z, topAt(z) + gap + stripe]);
  }
  // Its nose end cut on a slant: the top edge starts later than the bottom.
  const slant = stripe * 1.4;
  const upperCut = upper.filter(([z]) => z >= from + slant);
  const tail = (pts) => [...pts, [z1 + far, pts.at(-1)[1]]];
  const teal = [...tail(lower), ...tail(upperCut).reverse()];

  return ["left", "right"]
    .map((view) =>
      k.inView(
        view,
        `<path d="${pathOf(coral, true)}" fill="${c.coral}"/><path d="${pathOf(teal, true)}" fill="${c.teal}"/>`,
      ),
    )
    .join("");
}

// ---- the vehicles ----------------------------------------------------------------------

/**
 * `brand.promo` is the sponsor's exclusive livery (no roof board); without it
 * this is the Gonasi driving school's own livery (owner, 2026-12-10), whose
 * cars carry a roof board, so the roof's logo moves behind it.
 */
export default function gonasi({ k, brand }) {
  return k.kind === "lorry" ? lorry(k) : car(k, { board: !brand?.promo });
}

function car(k, { board = false } = {}) {
  const { L, box } = k;
  const c = COLORS;
  const far = 9;
  const van = k.kind === "van";
  const paint = k.rect(-far, -far, far, far, c.body);
  // Low under the front door, climbing from there to the window line at
  // the tail.
  const shape = {
    z0: box.zmin,
    z1: box.zmax,
    yFront: L.sill + 0.1,
    yRear: L.belt - 0.05,
    rise: L.door.z0,
  };
  const { yFront } = shape;
  const topAt = edge(shape);

  // The ends: the body's paint, the front bumper's foot coral as the sweep
  // starts, the back's bumper coral as it ends.
  const front = paint + k.rect(-far, -far, far, yFront, c.coral);
  const back = paint + k.rect(-far, -far, far, L.sill + 0.12, c.coral);

  // The lockup on the front door, on the largest clear paint over the
  // sweep (a moulding or a handle can split it): the G up to 24 cm.
  const doorEnd = L.door.z0 + (L.door.z1 - L.door.z0) * 0.62;
  const doors = k.clearRect(
    "both",
    L.door.z0,
    doorEnd,
    topAt(doorEnd) + 0.04,
    L.belt - 0.02,
    { inset: 0.03 },
  );
  const doorArt = [];
  if (doors && !van) {
    for (const view of ["left", "right"]) {
      const b = k.boxPx(view, doors.z0, doors.y1, doors.z1, doors.y0);
      doorArt.push(
        k.pixels(view, rowLockup(k.cap(b, 0.24 * k.scale(view)), c.navy)),
      );
    }
  }
  // A van: the lockup large on the tall blank side behind the cab's windows.
  if (van) {
    const panel = k.clearRect(
      "both",
      L.wheels.front.z,
      box.zmax,
      L.belt + 0.06,
      box.ymax,
      { inset: 0.08 },
    );
    if (panel && panel.y1 - panel.y0 > 0.3) {
      for (const view of ["left", "right"]) {
        const b = k.boxPx(view, panel.z0, panel.y1, panel.z1, panel.y0);
        doorArt.push(
          k.pixels(view, rowLockup(k.cap(b, 0.42 * k.scale(view)), c.navy)),
        );
      }
    }
  }

  // The top: the G on the bonnet, the stacked logo on the roof, both
  // upright as the car drives away.
  const top = [k.inView("top", paint)];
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
  const roof = L.roof;
  top.push(
    board
      ? // Behind the roof board: the lockup in a row across the roof.
        k.onTopWith(
          {
            z0: roof.board.z + 0.25,
            z1: roof.z1 - 0.15,
            x0: roof.x0 + 0.18,
            x1: roof.x1 - 0.18,
          },
          (b) => rowLockup(k.cap(b, 0.4 * k.scale("top")), c.navy),
        )
      : k.onTopWith(
          {
            z0: roof.z0 + (van ? 0.5 : 0.2),
            z1: roof.z1 - (van ? 0.5 : 0.2),
            x0: roof.x0 + 0.2,
            x1: roof.x1 - 0.2,
          },
          (b) => stacked(k.cap(b, (van ? 1.2 : 0.9) * k.scale("top")), c.navy),
        ),
  );

  return {
    defs: "",
    body: [
      k.inView("left", paint),
      k.inView("right", paint),
      sweep(k, shape),
      k.inView("front", front),
      k.inView("back", back),
      ...doorArt,
      ...top,
      backLockup(k),
    ].join("\n"),
  };
}

/**
 * The lorry: a light cab with its foot coral, and a light box with the sweep
 * along it from the drop-side rail at the nose to high at the tail, the
 * lockup large on the calm paint over it (the G about 70 cm) and the stacked
 * logo on the box's roof. The box's rear doors take no paint.
 */
function lorry(k) {
  const { L, box } = k;
  const c = COLORS;
  const far = 9;
  const cab = L.cab;
  const load = L.load;
  const paint = k.rect(-far, -far, far, far, c.body);
  const shape = {
    z0: load.z0 - 0.02,
    z1: load.z1,
    yFront: load.rail,
    yRear: load.y0 + (load.y1 - load.y0) * 0.62,
    rise: load.z0 + (load.z1 - load.z0) * 0.25,
  };
  const topAt = edge(shape);

  const cabFoot = k.rect(-far, -far, cab.z1, cab.sill + 0.14, c.coral);
  const side = paint + cabFoot;
  const front = paint + k.rect(-far, -far, far, cab.sill + 0.14, c.coral);

  const art = ["left", "right"].map((view) => {
    const s = k.scale(view);
    const zA = load.z0 + 0.25;
    const zB = load.z0 + (load.z1 - load.z0) * 0.78;
    const yLow = topAt(zB) + 0.12;
    const b = k.boxPx(view, zA, load.y1 - 0.15, zB, yLow);
    return k.pixels(view, rowLockup(k.cap(b, 0.7 * s), c.navy));
  });

  const top = [
    k.inView("top", paint),
    k.onTopWith(
      {
        z0: load.z0 + 0.5,
        z1: load.z1 - 0.5,
        x0: box.xmin + 0.2,
        x1: box.xmax - 0.2,
      },
      (b) => stacked(k.cap(b, 1.3 * k.scale("top")), COLORS.navy),
    ),
  ];

  return {
    defs: "",
    body: [
      k.inView("left", side),
      k.inView("right", side),
      sweep(k, shape, {
        bottom: load.y0 - 0.02,
        stripe: 0.08,
        open: false,
      }),
      k.inView("front", front),
      k.inView("back", paint),
      ...art,
      ...top,
    ].join("\n"),
  };
}

/**
 * The lockup small across the boot or tailgate, on the largest clear paint
 * between the lamps, the plate and the window (the G at most 18 cm).
 */
function backLockup(k) {
  const { L, box } = k;
  const r = k.clearRect(
    "back",
    box.xmin,
    box.xmax,
    L.sill + 0.14,
    L.belt + 0.05,
  );
  if (!r || r.y1 - r.y0 < 0.08 || r.z1 - r.z0 < 0.4) return "";
  const b = k.boxPx("back", r.z0, r.y1, r.z1, r.y0);
  const capped = k.cap(b, 0.18 * k.scale("back"));
  const w = Math.min(capped.w, 0.95 * k.scale("back"));
  return k.pixels(
    "back",
    rowLockup({ ...capped, x: capped.x + (capped.w - w) / 2, w }, COLORS.navy),
  );
}

// ---- the logo --------------------------------------------------------------------------

/**
 * The G alone on clear: in colour, or all white (`mono`, the school's brass
 * plates and board paint). The credits draw it beside the name, and the
 * scene's chip on the paint colour, so the word would only repeat it
 * (and their navy word vanishes on a dark page).
 */
export function logo({ mono = false } = {}) {
  const h = 512;
  const w = Math.round((MARK.w / MARK.h) * (h - 32)) + 32;
  const g = mark({ x: 16, y: 16, w: w - 32, h: h - 32 });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    ${mono ? `<g fill="#ffffff">${g.replace(/fill="#[0-9a-f]{6}"/gi, "")}</g>` : g}
  </svg>`;
}

/**
 * The school's profile logo (owner, 2026-12-10): the G and "Gonasi" in a
 * row in their navy, on clear, 1024 x 401 like every school's. The site's
 * row of the board's schools sets it on white tiles; uploaded on the
 * console's Profile tab, it wins over the livery's G.
 */
export function wideLogo() {
  const w = 1024;
  const h = 401;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    ${rowLockup({ x: 48, y: 48, w: w - 96, h: h - 96 }, COLORS.navy)}
  </svg>`;
}

// ---- the school's roof board and classroom -----------------------------------------

const HEAVY = "Poppins-ExtraBold.ttf";
const MEDIUM = "Poppins-Medium.ttf";

/** A line of text fitted in a box (pixels), centred, never stretched. */
function fitted(font, text, box, fill, tracking = 0.04) {
  const a = aspectOf(font, text, tracking);
  const height = Math.min(box.h, box.w / a);
  const x = box.x + (box.w - height * a) / 2;
  const y = box.y + (box.h - height) / 2;
  return `<path d="${line(font, text, { x, y, height, tracking })}" fill="${fill}"/>`;
}

/** The sweep and stripe along the foot of a flat picture, w x h pixels. */
function footSweep(w, h, depth) {
  const c = COLORS;
  const steps = 40;
  const at = (t) => h - depth * 0.25 - depth * 0.75 * t ** 2;
  const top = [];
  for (let i = 0; i <= steps; i++) top.push([(w * i) / steps, at(i / steps)]);
  const stripe = [];
  const from = 0.55;
  for (let i = 0; i <= steps; i++) {
    const t = from + ((1 - from) * i) / steps;
    stripe.push([w * t, at(t) - depth * 0.1]);
  }
  const back = stripe
    .map(([x, y]) => [x, y - depth * 0.09])
    .filter(([x]) => x >= w * from + depth * 0.12)
    .reverse();
  const d = (pts) =>
    pts
      .map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`)
      .join("");
  return [
    `<path d="${d([...top, [w, h], [0, h]])}Z" fill="${c.coral}"/>`,
    `<path d="${d([...stripe, ...back])}Z" fill="${c.teal}"/>`,
  ].join("");
}

/** The roof board, about a third bigger than a real one so the name reads. */
export const TOP_BOARD = { width: 1.35, height: 0.45, cut: 0.04 };

/**
 * The school's roof board: navy with a coral edge, their G and "Gonasi" in
 * white, DRIVING SCHOOL in teal under them.
 */
export function topBoard({ fonts }) {
  const c = COLORS;
  const w = 1200;
  const h = (w * TOP_BOARD.height) / TOP_BOARD.width;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    <rect width="${w}" height="${h}" fill="${c.coral}"/>
    <rect x="18" y="18" width="${w - 36}" height="${h - 36}" rx="16" fill="${c.navy}"/>
    ${rowLockup({ x: 70, y: 52, w: w - 140, h: 230 })}
    ${fitted(fonts[MEDIUM], "DRIVING SCHOOL", { x: 300, y: 318, w: w - 600, h: 44 }, c.teal, 0.2)}
  </svg>`;
}

/** The classroom banner (3.2 x 0.6 m on the wall). */
export function banner({ fonts }) {
  const c = COLORS;
  const w = 2048;
  const h = 384;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    <rect width="${w}" height="${h}" fill="${c.navy}"/>
    ${footSweep(w, h, 150)}
    ${rowLockup({ x: 90, y: 70, w: 760, h: 190 })}
    ${fitted(fonts[MEDIUM], "Learn to drive, one lesson at a time", { x: 960, y: 120, w: 1000, h: 70 }, c.white, 0.01)}
  </svg>`;
}

/** Two posters for the classroom wall: their logo, and learning to drive. */
export function posters({ fonts }) {
  const c = COLORS;
  const w = 1024;
  const h = 1418;
  const heavy = fonts[HEAVY];
  const medium = fonts[MEDIUM];
  const frame = (
    body,
  ) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    <rect width="${w}" height="${h}" fill="${c.navy}"/>
    ${body}
    ${footSweep(w, h, 300)}
  </svg>`;
  const logoPoster = frame(`
    ${stacked({ x: 150, y: 180, w: w - 300, h: 640 })}
    ${fitted(medium, "DRIVING SCHOOL", { x: 200, y: 900, w: w - 400, h: 56 }, c.teal, 0.2)}`);
  const lessons = frame(`
    ${mark({ x: w / 2 - 110, y: 120, w: 220, h: 256 })}
    ${fitted(heavy, "LEARN TO DRIVE", { x: 90, y: 470, w: w - 180, h: 110 }, c.white)}
    ${fitted(heavy, "ONE LESSON", { x: 160, y: 630, w: w - 320, h: 90 }, c.coral)}
    ${fitted(heavy, "AT A TIME", { x: 160, y: 750, w: w - 320, h: 90 }, c.coral)}
    ${fitted(medium, "Find Gonasi on DriveRush", { x: 180, y: 920, w: w - 360, h: 48 }, c.white, 0.01)}`);
  return [
    { id: "logo", svg: logoPoster },
    { id: "lessons", svg: lessons },
  ];
}
