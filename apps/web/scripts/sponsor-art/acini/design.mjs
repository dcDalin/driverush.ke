/**
 * Acini Driving School's own cars (Eldoret and Kisumu), redrawn from the
 * photos of their real fleet (reference-*.jpg, sent on WhatsApp on
 * 2026-12-16): not a style of ours. Like Stega, each board vehicle wears
 * the Acini car closest to it, and the owner asked for each to differ a
 * little, for some invention where the photos stop, and for their real
 * logo on every one of them, the truck included (2026-12-16).
 *
 *   saloon     their navy Axio (reference-saloon.jpg), in a brighter royal
 *              blue (owner, 2026-12-16: no black or very dark cars on the
 *              board, they read poorly on the table): their logo
 *              across both doors and on the bonnet, ACINI in white serif
 *              capitals on the front bumper; a thin sky-blue line along
 *              the waist is ours
 *   wagon      their black Fielder (reference-fielder-*.jpg), in white for
 *              the same reason: the navy panel across both doors, with their logo and "Learn
 *              Today, Drive Tomorrow. Lead for Life", a yellow line under
 *              it; KEEP DISTANCE and INSTANT BRAKES on the back ("BREAKS"
 *              on the real sticker)
 *   suv        the navy Fielder behind the Axio, in the sky blue of their
 *              roof box and truck: their logo on the doors over the yellow
 *              swoosh of the logo
 *   crossover  the silver car beside the Axio: their logo above the
 *              doors' moulding, the tagline below it, ACINI in sky blue on
 *              the bumper
 *   hatchback  their new logo as a car: white, the logo on the doors, a
 *              royal-blue sill with a yellow swoosh, the logo's double
 *              slashes on the wings
 *   pickup,    their white Isuzu ELF (reference-truck.jpg): white over a
 *   van,       sky-blue band, their logo large on the box, a no-entry
 *   lorry      ring, GIVE WAY and no-parking signs, CAUTION driver under
 *              instruction over the cab with an orange L and warning
 *              triangle, white slashes on the cab's blue, a yellow line
 *              on the bumper
 *
 * Their logo is the one they sent (logo.png, its black ground taken out,
 * the band behind DRIVING SCHOOL kept; logo-white.png, all white). On dark
 * paint it wears a white die-cut edge, as a vinyl sticker does, so its
 * navy letters still read. Other lettering is set in the closest free
 * typefaces: Arvo Bold for their serif capitals, Poppins for the rest.
 * Their phone numbers are left off until they confirm them.
 *
 * Their roof board: the Axio's sky-blue box with their logo on a white
 * plate, an L and a warning triangle, CAUTION DRIVER UNDER INSTRUCTION.
 *
 * Not copied: number plates, lettering on glass, stickers on windows.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { aspectOf, line } from "../lib.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** Their colours: the logo's from their file, the cars' off the photos. */
export const COLORS = {
  logoBlue: "#1550e0",
  logoNavy: "#0d1f78",
  logoYellow: "#f8c400",
  navy: "#1f2b6c",
  royal: "#2f56c8",
  panel: "#2c2f7c",
  black: "#151518",
  yellow: "#f2d40c",
  silver: "#b8bcc1",
  sky: "#86c5ec",
  skyInk: "#2f8fd8",
  boardSky: "#5eb2ec",
  red: "#e0262b",
  orange: "#f05a22",
  white: "#f7f7f4",
};

const TAGLINE = "Learn Today, Drive Tomorrow. Lead for Life";
const TOWNS = "Eldoret · Kisumu";

// ---- small helpers -----------------------------------------------------------------------

const n3 = (v) => (Math.round(v * 1000) / 1000).toString();
const pts = (list) => list.map(([a, b]) => `${n3(a)},${n3(b)}`).join(" ");
const poly = (list, fill, extra = "") =>
  `<polygon points="${pts(list)}" fill="${fill}"${extra}/>`;

// ---- their logo ----------------------------------------------------------------------------

/** Their logo files as data, for <image>; both are 1344 x 678. */
const dataUrl = (file) =>
  `data:image/png;base64,${readFileSync(path.join(HERE, file)).toString("base64")}`;
const LOGO = { colour: dataUrl("logo.png"), white: dataUrl("logo-white.png") };
const LW = 1344;
const LH = 678;
/** The rows of the logo above its yellow arc: ACINI and its band. */
const NO_ARC = 560;

/**
 * Their logo fitted and centred in a pixel box. `arc: false` leaves off
 * the yellow arc under it (where a car's height is short); `edge` is the
 * colour of a die-cut sticker's border round it, for dark paint.
 */
function logoIn(b, { white = false, arc = true, edge } = {}) {
  const rows = arc ? LH : NO_ARC;
  // The edge grows the logo's ink by `pad` logo pixels all round.
  const pad = edge ? 26 : 0;
  const vw = LW + 2 * pad;
  const vh = rows + 2 * pad;
  const w = Math.min(b.w, (b.h * vw) / vh);
  const h = (w * vh) / vw;
  const x = b.x + (b.w - w) / 2;
  const y = b.y + (b.h - h) / 2;
  const href = white ? LOGO.white : LOGO.colour;
  const image = `<image href="${href}" x="0" y="0" width="${LW}" height="${LH}"${edge ? ` filter="url(#acini-cut)"` : ""}/>`;
  const filter = edge
    ? `<defs><filter id="acini-cut" filterUnits="userSpaceOnUse" x="${-pad * 2}" y="${-pad * 2}" width="${LW + pad * 4}" height="${LH + pad * 4}"><feMorphology in="SourceAlpha" operator="dilate" radius="${pad}" result="grown"/><feFlood flood-color="${edge}"/><feComposite in2="grown" operator="in" result="cut"/><feMerge><feMergeNode in="cut"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`
    : "";
  return `<svg x="${n3(x)}" y="${n3(y)}" width="${n3(w)}" height="${n3(h)}" viewBox="${-pad} ${-pad} ${vw} ${vh}" preserveAspectRatio="xMidYMid meet">${filter}${image}</svg>`;
}

// ---- lettering and shapes ------------------------------------------------------------------

/**
 * A line of text fitted in a box (pixels), centred (or set against `align`),
 * never stretched; an optional keyline round it, `edge` of its height, and
 * an optional `shadow` colour set off down and right (their engraved look).
 */
function fitted(
  font,
  text,
  box,
  { tracking = 0.02, fill, keyline, edge = 0.1, align = "center", shadow },
) {
  const a = aspectOf(font, text, tracking);
  const pad = keyline ? edge : 0;
  const height = Math.min(box.h / (1 + pad), box.w / (a + pad));
  const width = height * a;
  const x =
    align === "left"
      ? box.x + (height * pad) / 2
      : align === "right"
        ? box.x + box.w - width - (height * pad) / 2
        : box.x + (box.w - width) / 2;
  const y = box.y + (box.h - height) / 2;
  const d = line(font, text, { x, y, height, tracking });
  const parts = [];
  if (keyline) {
    parts.push(
      `<path d="${d}" fill="${keyline}" stroke="${keyline}" stroke-width="${n3(height * edge)}" stroke-linejoin="round"/>`,
    );
  }
  if (shadow) {
    const off = height * 0.05;
    parts.push(
      `<path d="${d}" fill="${shadow}" transform="translate(${n3(off)} ${n3(off)})"/>`,
    );
  }
  parts.push(`<path d="${d}" fill="${fill}"/>`);
  return { height, width, x, y, svg: `<g>${parts.join("")}</g>` };
}

/** Lettering drawn into a box of side space on both sides, upright. */
function onBothSides(k, area, draw) {
  return ["left", "right"]
    .map((view) =>
      k.pixels(
        view,
        draw(k.boxPx(view, area.z0, area.y1, area.z1, area.y0), view),
      ),
    )
    .join("");
}

/** A warning triangle with a letter in it ("L" or "!"), in pixels. */
function triangle(fonts, cx, cy, size, { stroke, fill = "none", ink, glyph }) {
  const h = (size * Math.sqrt(3)) / 2;
  const p = [
    [cx, cy - h * 0.62],
    [cx + size / 2, cy + h * 0.38],
    [cx - size / 2, cy + h * 0.38],
  ];
  const g = glyph
    ? fitted(
        fonts["Poppins-ExtraBold.ttf"],
        glyph,
        { x: cx - size * 0.2, y: cy - h * 0.12, w: size * 0.4, h: h * 0.42 },
        { fill: ink ?? stroke, tracking: 0 },
      ).svg
    : "";
  return (
    poly(
      p,
      fill,
      ` stroke="${stroke}" stroke-width="${n3(size * 0.12)}" stroke-linejoin="round"`,
    ) + g
  );
}

/** A learner's L as a bare letter shape, in pixels, `s` tall. */
function lShape(x, y, s, fill) {
  const t = s * 0.24;
  return poly(
    [
      [x, y],
      [x + t, y],
      [x + t, y + s - t],
      [x + s * 0.62, y + s - t],
      [x + s * 0.62, y + s],
      [x, y + s],
    ],
    fill,
  );
}

/** The yellow swoosh of their logo, along a side, in metres. */
function swoosh(z0, z1, y, rise, thick, fill) {
  const mid = (z0 + z1) / 2;
  return `<path d="M${n3(z1)} ${n3(y)} Q${n3(mid)} ${n3(y + rise * 2)} ${n3(z0)} ${n3(y + rise * 0.6)} Q${n3(mid)} ${n3(y + rise * 2 - thick)} ${n3(z1)} ${n3(y)} Z" fill="${fill}"/>`;
}

// ---- where things go on a car --------------------------------------------------------------

/** Shared measures: along (0 rear wheel, 1 front wheel), down (0 belt, 1 sill). */
function measures(k) {
  const { L } = k;
  const rear = L.wheels.rear.z;
  const front = L.wheels.front.z;
  const wb = rear - front;
  const band = L.belt - L.sill;
  return {
    far: 9,
    zAt: (u) => rear - u * wb,
    yAt: (v) => L.belt - v * band,
  };
}

/** The five views drawn from side, top, front and back pictures, and extras. */
function assemble(k, { side, top, front, back, extra = [] }) {
  return {
    defs: "",
    body: [
      k.inView("left", side),
      k.inView("right", side),
      k.inView("top", top),
      k.inView("front", front),
      k.inView("back", back),
      ...extra,
    ].join("\n"),
  };
}

/** The largest clear paint of a stretch of both sides. */
const spot = (k, zA, zB, yA, yB, inset = 0.02) =>
  k.clearRect("both", Math.min(zA, zB), Math.max(zA, zB), yA, yB, { inset });

/** Their logo on both doors, as large as the clear paint allows. */
function logoOnDoors(k, area, { cap = 0.5, ...opts } = {}) {
  if (!area) return "";
  return onBothSides(k, area, (b, view) =>
    logoIn(k.cap(b, cap * k.scale(view)), { arc: false, ...opts }),
  );
}

/** Something on the bonnet, read from in front of the car. */
function onBonnet(k, draw, { depth = 0.75, across = 0.85 } = {}) {
  const bon = k.L.bonnet;
  const z0 = bon.z0 + 0.06;
  return k.onTopWith(
    {
      z0,
      z1: Math.min(bon.z1 - 0.06, z0 + (bon.z1 - bon.z0) * depth),
      x0: bon.x0 * across,
      x1: bon.x1 * across,
    },
    (b) =>
      `<g transform="rotate(180 ${n3(b.x + b.w / 2)} ${n3(b.y + b.h / 2)})">${draw(b)}</g>`,
  );
}

/** Their logo on the roof behind the roof board, read as it drives away. */
function onRoof(k, opts) {
  const { L } = k;
  if (!L.roof.clear) return "";
  return k.onTopWith(
    {
      z0: L.roof.board.z + 0.4,
      z1: L.roof.z1 - 0.12,
      x0: L.roof.x0 + 0.12,
      x1: L.roof.x1 - 0.12,
    },
    (b) => logoIn(b, opts),
  );
}

/** Something across the front bumper, in the front view's pixels. */
function onBumper(k, draw, { share = 0.42, across = 0.55 } = {}) {
  const { L, box } = k;
  const top = L.sill + (L.bonnet.y - L.sill) * share;
  const b = k.boxPx(
    "front",
    box.xmin * across,
    top - 0.02,
    box.xmax * across,
    L.sill + 0.05,
  );
  return k.pixels("front", draw(b));
}

/** The back's clear paint under the window, as a pixel box (or null). */
function backBox(k, yA, yB, inset = 0.04) {
  const { box } = k;
  const r = k.clearRect("back", box.xmin, box.xmax, yA, yB, { inset });
  return r ? k.boxPx("back", r.z0, r.y1, r.z1, r.y0) : null;
}

/** Their KEEP DISTANCE sticker: white, red letters, a yellow warning triangle. */
function keepDistance(fonts, b) {
  const h = b.h;
  return [
    `<rect x="${n3(b.x)}" y="${n3(b.y)}" width="${n3(b.w)}" height="${n3(h)}" fill="${COLORS.white}"/>`,
    triangle(fonts, b.x + h * 0.55, b.y + h * 0.55, h * 0.72, {
      stroke: COLORS.black,
      fill: COLORS.yellow,
      ink: COLORS.black,
      glyph: "!",
    }),
    fitted(
      fonts["Poppins-ExtraBold.ttf"],
      "KEEP DISTANCE  L",
      { x: b.x + h * 1.05, y: b.y + h * 0.18, w: b.w - h * 1.25, h: h * 0.64 },
      { fill: COLORS.red, tracking: 0.03 },
    ).svg,
  ].join("");
}

/** The back: their logo over the KEEP DISTANCE sticker. */
function logoAndSticker(k, fonts, logoOpts) {
  const { L } = k;
  const back = backBox(k, L.sill + 0.06, L.belt - 0.02);
  if (!back) return "";
  const s = k.scale("back");
  const kh = Math.min(back.h * 0.3, 0.075 * s);
  const logoBox = {
    x: back.x,
    y: back.y,
    w: back.w,
    h: Math.min(back.h - kh * 1.3, 0.2 * s),
  };
  return k.pixels(
    "back",
    logoIn(logoBox, { arc: false, ...logoOpts }) +
      keepDistance(fonts, {
        x: back.x + back.w * 0.2,
        y: back.y + back.h - kh,
        w: back.w * 0.6,
        h: kh,
      }),
  );
}

// ---- the painters, one per real Acini car ------------------------------------------------

/** Which of their cars each board vehicle wears (owner, 2026-12-16). */
const WHICH = {
  saloon: axio,
  wagon: fielder,
  suv: skyFielder,
  crossover: silver,
  hatchback: newLook,
  pickup: elf,
  van: elf,
  lorry: elf,
};

export default function acini({ k, fonts }) {
  const paint = WHICH[k.car] ?? (k.kind === "car" ? axio : elf);
  return paint(k, fonts);
}

const CUT = { edge: COLORS.white };

// -- the Axio in royal blue (saloon) --

function axio(k, fonts) {
  const { L } = k;
  const c = COLORS;
  const { far, zAt, yAt } = measures(k);
  const navy = k.rect(-far, -far, far, far, c.royal);
  // Ours: a thin sky-blue line along the waist, nose to tail.
  const side = navy + k.rect(-far, L.belt - 0.045, far, L.belt - 0.03, c.sky);
  const extra = [
    logoOnDoors(k, spot(k, zAt(0.95), zAt(0.05), yAt(0.95), yAt(0.08)), CUT),
    onBumper(
      k,
      (b) =>
        fitted(fonts["Arvo-Bold.ttf"], "ACINI", b, {
          fill: c.white,
          shadow: c.sky,
          tracking: 0.08,
        }).svg,
    ),
    onBonnet(k, (b) => logoIn(b, CUT)),
    logoAndSticker(k, fonts, CUT),
  ];
  return assemble(k, { side, top: navy, front: navy, back: navy, extra });
}

// -- the Fielder in white with the navy panel (wagon) --

function fielder(k, fonts) {
  const { L, box } = k;
  const c = COLORS;
  const { far, yAt } = measures(k);
  const body = k.rect(-far, -far, far, far, c.white);
  // The panel: across both doors, from the handles to the sill, with a
  // yellow line under it.
  const pz0 = L.door.z0 + 0.02;
  const pz1 = L.door.z1 + 0.1;
  const py1 = yAt(0.2);
  const py0 = Math.max(L.sill + 0.06, yAt(0.95));
  const side = [
    body,
    k.rect(pz0, py0, pz1, py1, c.panel),
    k.rect(pz0 + 0.04, py0 - 0.035, pz1, py0 - 0.012, c.yellow),
  ].join("");
  const extra = [
    onBothSides(k, { z0: pz0, z1: pz1, y0: py0, y1: py1 }, (b) => {
      const pad = b.h * 0.07;
      const tagH = b.h * 0.13;
      return (
        logoIn(
          {
            x: b.x + pad,
            y: b.y + pad,
            w: b.w - 2 * pad,
            h: b.h - tagH - pad * 2.6,
          },
          { arc: false, ...CUT },
        ) +
        fitted(
          fonts["Poppins-Medium.ttf"],
          TAGLINE,
          {
            x: b.x + pad * 2,
            y: b.y + b.h - tagH - pad,
            w: b.w - pad * 4,
            h: tagH,
          },
          { fill: c.white, tracking: 0.01 },
        ).svg
      );
    }),
    // Front: a navy plate on the bumper with ACINI in yellow.
    onBumper(
      k,
      (b) =>
        `<rect x="${n3(b.x)}" y="${n3(b.y)}" width="${n3(b.w)}" height="${n3(b.h)}" rx="${n3(b.h * 0.12)}" fill="${c.panel}"/>${
          fitted(
            fonts["Poppins-ExtraBold.ttf"],
            "ACINI",
            { x: b.x, y: b.y + b.h * 0.15, w: b.w, h: b.h * 0.7 },
            { fill: c.yellow, tracking: 0.06 },
          ).svg
        }`,
      { across: 0.45 },
    ),
    onBonnet(k, (b) => logoIn(b, CUT)),
    onRoof(k, CUT),
  ];
  // The back: their logo, then INSTANT BRAKES over KEEP DISTANCE, as on
  // their tailgate.
  const back = backBox(k, L.sill + 0.06, L.belt - 0.04);
  if (back) {
    const s = k.scale("back");
    const kh = Math.min(back.h * 0.26, 0.08 * s);
    const ih = kh * 0.62;
    const stickersTop = back.y + back.h - kh * 1.2 - ih;
    extra.push(
      k.pixels(
        "back",
        `${logoIn(
          {
            x: back.x,
            y: back.y,
            w: back.w,
            h: Math.min(stickersTop - back.y - ih * 0.3, 0.2 * s),
          },
          { arc: false, ...CUT },
        )}<rect x="${n3(back.x + back.w * 0.3)}" y="${n3(stickersTop)}" width="${n3(back.w * 0.4)}" height="${n3(ih)}" fill="${c.white}"/>${
          fitted(
            fonts["Poppins-ExtraBold.ttf"],
            "INSTANT BRAKES",
            {
              x: back.x + back.w * 0.31,
              y: stickersTop + ih * 0.15,
              w: back.w * 0.38,
              h: ih * 0.7,
            },
            { fill: c.red, tracking: 0.03 },
          ).svg
        }${keepDistance(fonts, {
          x: back.x + back.w * 0.1,
          y: back.y + back.h - kh * 1.05,
          w: back.w * 0.8,
          h: kh,
        })}`,
      ),
    );
  }
  return assemble(k, {
    side,
    top: body,
    front: body,
    back:
      body +
      k.rect(box.xmin - 1, L.sill, box.xmax + 1, L.sill + 0.02, c.yellow),
    extra,
  });
}

// -- the Fielder in sky blue (suv) --

function skyFielder(k, fonts) {
  const c = COLORS;
  const { far, zAt, yAt } = measures(k);
  const navy = k.rect(-far, -far, far, far, c.sky);
  const side = [
    navy,
    swoosh(zAt(1.05), zAt(-0.05), yAt(0.9), 0.07, 0.035, c.logoYellow),
  ].join("");
  const extra = [
    logoOnDoors(k, spot(k, zAt(0.95), zAt(0.05), yAt(0.8), yAt(0.05)), CUT),
    onBonnet(k, (b) => logoIn(b, CUT)),
    onRoof(k, CUT),
    logoAndSticker(k, fonts, CUT),
  ];
  return assemble(k, { side, top: navy, front: navy, back: navy, extra });
}

// -- the silver car (crossover) --

function silver(k, fonts) {
  const { L } = k;
  const c = COLORS;
  const { far, zAt } = measures(k);
  const body = k.rect(-far, -far, far, far, c.silver);
  // Its doors have a moulding across them: their logo goes over it, as a
  // decal does, between the top band's top and the bottom band's foot.
  const upper = spot(k, zAt(0.95), zAt(0.05), L.belt - 0.35, L.belt);
  const lower = spot(k, zAt(0.95), zAt(0.05), L.sill + 0.05, L.belt - 0.38);
  const extra = [];
  if (upper && lower) {
    extra.push(
      logoOnDoors(
        k,
        {
          z0: Math.max(upper.z0, lower.z0),
          z1: Math.min(upper.z1, lower.z1),
          y0: lower.y0,
          y1: upper.y1,
        },
        { cap: 0.45 },
      ),
    );
  }
  extra.push(
    onBonnet(k, (b) => logoIn(b)),
    onBumper(
      k,
      (b) =>
        fitted(fonts["Arvo-Bold.ttf"], "ACINI", b, {
          fill: c.skyInk,
          shadow: c.logoNavy,
          tracking: 0.08,
        }).svg,
    ),
    logoAndSticker(k, fonts, {}),
  );
  return assemble(k, { side: body, top: body, front: body, back: body, extra });
}

// -- their new logo as a car (hatchback) --

/** The logo's double slashes, in side metres, leaning back. */
function slashes(z, y0, y1, w, fill) {
  const lean = (y1 - y0) * 0.35;
  const one = (dz) =>
    poly(
      [
        [z + dz, y0],
        [z + dz + w, y0],
        [z + dz + w + lean, y1],
        [z + dz + lean, y1],
      ],
      fill,
    );
  return one(0) + one(w * 1.7);
}

function newLook(k, fonts) {
  const { L, box } = k;
  const c = COLORS;
  const { far, zAt, yAt } = measures(k);
  const white = k.rect(-far, -far, far, far, c.white);
  const sillTop = yAt(0.9);
  const side = [
    white,
    k.rect(-far, -far, far, sillTop, c.logoBlue),
    swoosh(zAt(1.1), zAt(-0.1), sillTop + 0.02, 0.05, 0.03, c.logoYellow),
    slashes(zAt(1) - 0.55, yAt(0.65), yAt(0.15), 0.045, c.logoBlue),
  ].join("");
  const extra = [
    logoOnDoors(k, spot(k, zAt(1) + 0.1, zAt(0) - 0.1, sillTop + 0.05, L.belt)),
    onBonnet(k, (b) => logoIn(b)),
    onRoof(k, {}),
    logoAndSticker(k, fonts, {}),
  ];
  const front =
    white +
    k.rect(-far, -far, far, L.sill + (L.bonnet.y - L.sill) * 0.3, c.logoBlue);
  return assemble(k, {
    side,
    top: white,
    front,
    back:
      white +
      k.rect(box.xmin - 1, -far, box.xmax + 1, L.sill + 0.06, c.logoBlue),
    extra,
  });
}

// -- the white Isuzu ELF (pickup, van, lorry) --

/** Their three road signs on the box, in pixels, `d` across each. */
function roadSigns(fonts, x, y, d, gap) {
  const c = COLORS;
  const r = d / 2;
  const ring = `<circle cx="${n3(x + r)}" cy="${n3(y + r)}" r="${n3(r * 0.9)}" fill="${c.white}" stroke="${c.red}" stroke-width="${n3(r * 0.18)}"/>`;
  const gx = x + d + gap;
  const give = [
    poly(
      [
        [gx, y],
        [gx + d, y],
        [gx + d / 2, y + d * 0.9],
      ],
      c.white,
      ` stroke="${c.red}" stroke-width="${n3(d * 0.09)}" stroke-linejoin="round"`,
    ),
    fitted(
      fonts["Poppins-Bold.ttf"],
      "GIVE",
      { x: gx + d * 0.3, y: y + d * 0.16, w: d * 0.4, h: d * 0.14 },
      { fill: c.red, tracking: 0.02 },
    ).svg,
    fitted(
      fonts["Poppins-Bold.ttf"],
      "WAY",
      { x: gx + d * 0.33, y: y + d * 0.34, w: d * 0.34, h: d * 0.14 },
      { fill: c.red, tracking: 0.02 },
    ).svg,
  ].join("");
  const px = x + 2 * (d + gap) + r;
  const py = y + r;
  const s = r * 0.62;
  const noParking = `<circle cx="${n3(px)}" cy="${n3(py)}" r="${n3(r * 0.9)}" fill="${c.logoBlue}" stroke="${c.red}" stroke-width="${n3(r * 0.16)}"/><path d="M${n3(px - s)} ${n3(py - s)}L${n3(px + s)} ${n3(py + s)}" stroke="${c.red}" stroke-width="${n3(r * 0.16)}"/>`;
  return ring + give + noParking;
}

/** The caution header: an L, ACINI DRIVING SCHOOL over CAUTION driver under instruction, a triangle. */
function cautionHeader(fonts, b) {
  const c = COLORS;
  const lS = b.h * 0.9;
  const tx = b.x + lS * 0.85;
  const tw = b.w - lS * 0.85 - b.h * 0.95;
  const ts = b.h * 0.75;
  return [
    lShape(b.x, b.y + b.h * 0.05, lS, c.orange),
    fitted(
      fonts["Arvo-Bold.ttf"],
      "ACINI DRIVING SCHOOL",
      { x: tx, y: b.y, w: tw, h: b.h * 0.42 },
      { fill: c.skyInk, tracking: 0.03 },
    ).svg,
    fitted(
      fonts["Arvo-Bold.ttf"],
      "CAUTION driver under instruction",
      { x: tx, y: b.y + b.h * 0.52, w: tw, h: b.h * 0.4 },
      { fill: c.orange, tracking: 0.01 },
    ).svg,
    poly(
      [
        [b.x + b.w - ts / 2, b.y + b.h * 0.08],
        [b.x + b.w, b.y + b.h * 0.08 + ts * 0.9],
        [b.x + b.w - ts, b.y + b.h * 0.08 + ts * 0.9],
      ],
      c.orange,
    ),
    fitted(
      fonts["Poppins-ExtraBold.ttf"],
      "!",
      {
        x: b.x + b.w - ts * 0.62,
        y: b.y + b.h * 0.08 + ts * 0.32,
        w: ts * 0.24,
        h: ts * 0.48,
      },
      { fill: c.black, tracking: 0 },
    ).svg,
  ].join("");
}

/** White slashes over the cab's blue, as on the ELF's doors, in metres. */
function cabSlashes(z0, z1, y0, y1, fill) {
  const out = [];
  const w = 0.07;
  const lean = (y1 - y0) * 0.6;
  for (let i = 0; i < 3; i++) {
    const z = z0 + (z1 - z0) * (0.35 + i * 0.16);
    out.push(
      poly(
        [
          [z, y0],
          [z + w, y0],
          [z + w - lean, y1],
          [z - lean, y1],
        ],
        fill,
      ),
    );
  }
  return out.join("");
}

function elf(k, fonts) {
  const { L, box } = k;
  const c = COLORS;
  const far = 9;
  const lorry = k.kind === "lorry";
  const van = k.kind === "van";
  const extra = [];
  const white = k.rect(-far, -far, far, far, c.white);

  // The sky-blue band: the bottom of the box (lorry), or the lower body.
  const bandTop = lorry
    ? L.load.rail + 0.02
    : L.sill + (L.belt - L.sill) * (van ? 0.32 : 0.25);
  const sideArt = [white];
  if (lorry) {
    sideArt.push(
      k.rect(L.load.z0, L.load.y0, far, bandTop, c.sky),
      // The cab's lower half, with white slashes.
      k.rect(-far, -far, L.cab.z1, L.cab.belt - 0.05, c.sky),
      cabSlashes(L.cab.z0, L.cab.z1, L.cab.sill, L.cab.belt - 0.05, c.white),
    );
  } else {
    sideArt.push(
      k.rect(-far, -far, far, bandTop, c.sky),
      cabSlashes(
        L.wheels.front.z - 0.6,
        L.wheels.front.z + 0.35,
        L.sill,
        bandTop,
        c.white,
      ),
    );
  }

  // Their logo, large, above the band: across the lorry's box, the van's
  // flank, the pickup's bed.
  const logoArea = lorry
    ? {
        z0: L.load.z0 + 0.15,
        z1: L.load.z1 - 0.15,
        y0: bandTop + 0.05,
        y1: L.load.y1 - 0.55,
      }
    : van
      ? spot(
          k,
          L.wheels.front.z + 0.3,
          box.zmax - 0.2,
          L.belt + 0.05,
          box.ymax - 0.1,
        )
      : spot(k, box.zmin + 0.2, box.zmax - 0.1, bandTop + 0.03, L.belt);
  if (logoArea) {
    extra.push(
      onBothSides(k, logoArea, (b, view) =>
        logoIn(k.cap(b, (lorry ? 0.75 : 0.55) * k.scale(view)), {
          arc: false,
        }),
      ),
    );
  }
  // The signs: high on the lorry's box, along the van's doors, towards the
  // nose; the pickup has none.
  const signArea = lorry
    ? {
        z0: L.load.z0 + 0.2,
        z1: L.load.z1 - 0.2,
        y0: L.load.y1 - 0.5,
        y1: L.load.y1 - 0.08,
      }
    : van
      ? spot(k, L.wheels.front.z + 0.3, box.zmax - 0.2, bandTop + 0.03, L.belt)
      : null;
  if (signArea) {
    extra.push(
      onBothSides(k, signArea, (b, view) => {
        const s = k.scale(view);
        const d = Math.min(b.h * 0.85, (lorry ? 0.36 : 0.22) * s);
        const gap = d * 0.35;
        const total = d * 3 + gap * 2;
        const x = view === "left" ? b.x + d * 0.2 : b.x + b.w - total - d * 0.2;
        return roadSigns(fonts, x, b.y + (b.h - d) / 2, d, gap);
      }),
    );
  }
  // The lorry's cab door: their logo.
  if (lorry) {
    const door = spot(
      k,
      L.cab.z0,
      L.cab.z1,
      L.cab.belt - 0.03,
      L.cab.top - 0.05,
      0.03,
    );
    if (door) {
      extra.push(
        onBothSides(k, door, (b, view) =>
          logoIn(k.cap(b, 0.3 * k.scale(view)), { arc: false }),
        ),
      );
    }
  }
  const side = sideArt.join("");

  // The front: blue below, a yellow line on the bumper, the L; their logo
  // over the grille; the caution header over the cab (lorry).
  const sf = k.scale("front");
  const fBand = lorry ? L.cab.belt - 0.05 : bandTop;
  const front = [
    white,
    k.rect(-far, -far, far, fBand, c.sky),
    k.rect(-far, L.sill + 0.08, far, L.sill + 0.12, c.logoYellow),
  ].join("");
  const [lx, ly] = k.pt.front(box.xmax * 0.7, L.sill + 0.17);
  extra.push(k.pixels("front", lShape(lx, ly, 0.12 * sf, c.orange)));
  extra.push(
    k.pixels(
      "front",
      logoIn(
        k.boxPx(
          "front",
          box.xmin * 0.8,
          fBand + (lorry ? 0.26 : 0.16),
          box.xmax * 0.8,
          fBand + 0.02,
        ),
        { arc: false },
      ),
    ),
  );
  if (lorry) {
    const hb = k.boxPx(
      "front",
      box.xmin + 0.1,
      L.load.y1 - 0.08,
      box.xmax - 0.1,
      L.cab.top + 0.12,
    );
    extra.push(k.pixels("front", cautionHeader(fonts, k.cap(hb, 0.42 * sf))));
  }
  // The back: the caution header across the doors or tailgate.
  const back = backBox(k, L.sill + 0.08, lorry ? L.load.y1 - 0.1 : L.belt);
  if (back) {
    const sb = k.scale("back");
    extra.push(
      k.pixels(
        "back",
        cautionHeader(fonts, k.cap(back, (lorry ? 0.4 : 0.16) * sb)),
      ),
    );
  }
  // The roof, for the camera above: their logo, read as it drives away.
  if (lorry) {
    extra.push(
      k.onTopWith(
        {
          z0: L.load.z0 + 0.4,
          z1: L.load.z1 - 0.3,
          x0: box.xmin + 0.15,
          x1: box.xmax - 0.15,
        },
        (b) => logoIn(b),
      ),
    );
  } else {
    extra.push(onRoof(k, {}));
  }
  return assemble(k, { side, top: white, front, back: white, extra });
}

// ---- the logo ------------------------------------------------------------------------------

/** Their logo as sent; `mono` is the all-white one, for brass and board paint. */
export function logo({ mono }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${LW}" height="${LH}" viewBox="0 0 ${LW} ${LH}">${logoIn({ x: 0, y: 0, w: LW, h: LH }, { white: mono })}</svg>`;
}

// ---- the roof board (app/components/board/top-board.ts) --------------------------------------

/** The roof board's size on the board cars, in metres, and its corner cut. */
export const TOP_BOARD = { width: 1.35, height: 0.45, cut: 0.05 };

/**
 * Their sky-blue roof box (reference-saloon.jpg), with their logo on a
 * white plate: an L plate on the left, a warning triangle on the right,
 * CAUTION DRIVER UNDER INSTRUCTION under it.
 */
export function topBoard({ fonts }) {
  const c = COLORS;
  const w = 1200;
  const h = (w * TOP_BOARD.height) / TOP_BOARD.width;
  const rim = 14;
  const plate = (cx, cy, s) =>
    `<rect x="${cx - s / 2}" y="${cy - s / 2}" width="${s}" height="${s}" fill="${c.white}"/>${lShape(
      cx - s * 0.25,
      cy - s * 0.33,
      s * 0.66,
      c.red,
    )}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    <rect width="${w}" height="${h}" fill="${c.boardSky}"/>
    <rect x="${rim}" y="${rim}" width="${w - 2 * rim}" height="${h - 2 * rim}" fill="none" stroke="${c.white}" stroke-width="6"/>
    <rect x="250" y="36" width="${w - 500}" height="262" rx="18" fill="${c.white}"/>
    ${logoIn({ x: 266, y: 44, w: w - 532, h: 246 })}
    ${fitted(fonts["Poppins-Bold.ttf"], "CAUTION  ·  DRIVER UNDER INSTRUCTION", { x: 160, y: 322, w: w - 320, h: 44 }, { fill: c.logoNavy, tracking: 0.04 }).svg}
    ${plate(135, 170, 150)}
    ${triangle(fonts, w - 135, 180, 160, { stroke: c.red, fill: c.white, ink: c.black, glyph: "!" })}
  </svg>`;
}

// ---- the classroom's walls (app/lib/board/room.ts) -------------------------------------------

/**
 * The wall banner (3.2 x 0.6 m): their logo on white, their tagline and
 * towns on a navy band, the logo's blue slashes and yellow swoosh.
 */
export function banner({ fonts }) {
  const w = 2048;
  const h = 384;
  const c = COLORS;
  const slash = (x, fill) =>
    poly(
      [
        [x, h],
        [x + 46, h],
        [x + 146, 0],
        [x + 100, 0],
      ],
      fill,
    );
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    <rect width="${w}" height="${h}" fill="${c.white}"/>
    ${slash(10, c.logoBlue)}${slash(90, c.logoBlue)}
    ${logoIn({ x: 250, y: 24, w: 640, h: 336 })}
    <rect x="960" y="70" width="900" height="200" rx="24" fill="${c.logoNavy}"/>
    ${fitted(fonts["Poppins-Bold.ttf"], TAGLINE, { x: 995, y: 96, w: 830, h: 66 }, { fill: c.white, tracking: 0.01 }).svg}
    ${fitted(fonts["Poppins-ExtraBold.ttf"], TOWNS.toUpperCase(), { x: 995, y: 188, w: 830, h: 56 }, { fill: c.logoYellow, tracking: 0.08 }).svg}
    <path d="M960 330 Q1410 290 1860 322 Q1410 304 960 344 Z" fill="${c.logoYellow}"/>
    ${slash(w - 230, c.logoBlue)}${slash(w - 150, c.logoBlue)}
  </svg>`;
}

/**
 * Two framed posters (0.52 x 0.72 m): their logo with their tagline, and an
 * invitation to learn with them in Eldoret and Kisumu. No prices and no
 * promises about passing.
 */
export function posters({ fonts }) {
  const w = 1024;
  const h = 1418;
  const c = COLORS;
  const heavy = fonts["Poppins-ExtraBold.ttf"];
  const medium = fonts["Poppins-Medium.ttf"];
  const bold = fonts["Poppins-Bold.ttf"];
  const centred = (font, text, y, wanted, fill, tracking = 0.02) =>
    fitted(font, text, { x: 80, y, w: w - 160, h: wanted }, { fill, tracking })
      .svg;
  const swooshPx = (y) =>
    `<path d="M90 ${y} Q512 ${y - 50} 934 ${y - 8} Q512 ${y - 28} 90 ${y + 22} Z" fill="${c.logoYellow}"/>`;
  const logoPoster = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    <rect width="${w}" height="${h}" fill="${c.white}"/>
    <rect width="${w}" height="60" fill="${c.logoBlue}"/>
    <rect y="60" width="${w}" height="16" fill="${c.logoYellow}"/>
    ${logoIn({ x: 70, y: 260, w: w - 140, h: 460 })}
    ${centred(bold, "Learn Today, Drive Tomorrow.", 800, 54, c.logoNavy)}
    ${centred(bold, "Lead for Life", 878, 54, c.logoNavy)}
    ${swooshPx(1010)}
    <rect y="${h - 220}" width="${w}" height="220" fill="${c.logoNavy}"/>
    ${centred(heavy, TOWNS.toUpperCase(), h - 150, 80, c.white, 0.06)}
  </svg>`;
  const lessons = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    <rect width="${w}" height="${h}" fill="${c.white}"/>
    <rect width="${w}" height="250" fill="${c.logoNavy}"/>
    ${centred(heavy, "LEARN TO DRIVE", 62, 100, c.white)}
    ${centred(medium, "with", 182, 44, c.logoYellow)}
    ${logoIn({ x: 110, y: 330, w: w - 220, h: 420 })}
    ${centred(bold, "Lessons for learners", 820, 56, c.logoNavy)}
    ${centred(medium, "with an instructor beside you", 896, 44, c.logoNavy)}
    ${swooshPx(1030)}
    <rect y="${h - 230}" width="${w}" height="230" fill="${c.logoBlue}"/>
    ${centred(medium, "Find us in", h - 196, 44, c.white)}
    ${centred(heavy, TOWNS.toUpperCase(), h - 128, 80, c.logoYellow, 0.06)}
  </svg>`;
  return [
    { id: "logo", svg: logoPoster },
    { id: "lessons", svg: lessons },
  ];
}
