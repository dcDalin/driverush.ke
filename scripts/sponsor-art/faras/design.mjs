/**
 * Faras's cars, as on the photos of their fleet (reference-*.jpg): not a
 * style of ours. Faras is a ride-hailing company, not a driving school: a
 * premium client whose exclusive livery learners with no school pass see
 * (owner, 2026-12-04). Their cars are white with one big green panel on
 * each side across the doors, square at the front and rounded at the back,
 * holding their emblem (a white ring and disc with a green horse's head,
 * traced from their logo by trace.mjs) and FARAS in white. A small green
 * FARAS sits on the boot or tailgate.
 *
 * Their cars have no roof board, so this design draws none (no `topBoard`,
 * no `TOP_BOARD`), and no classroom art: a promotion wears a car only.
 * Drawn for the vehicles they run: the saloon, the hatchback, the SUV and
 * the pickup (`--cars saloon,hatchback,suv,pickup`).
 *
 * FARAS is set in Poppins Bold, the closest free face to their wordmark.
 * When Faras sends their artwork files, they replace the trace and the face.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { aspectOf, line, pathOf } from "../lib.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** Their colours, off their logo file. */
export const COLORS = {
  green: "#029e33",
  navy: "#18384a",
  white: "#f7f7f4",
};

const WORD_FONT = "Poppins-Bold.ttf";

// ---- the traced emblem -----------------------------------------------------------------

const traced = readFileSync(path.join(HERE, "faras.svg"), "utf8");
const part = (name) => {
  const g = new RegExp(`<g id="${name}"[\\s\\S]*?</g>`).exec(traced)[0];
  return g;
};
const WHITE = part("white");
const NAVY = part("navy");
/** The emblem's circle in the traced picture's pixels. */
const CIRCLE = (() => {
  const [x, y, w, h] = /data-circle="([^"]+)"/
    .exec(traced)[1]
    .split(" ")
    .map(Number);
  return { cx: x + w / 2, cy: y + h / 2, d: Math.max(w, h) };
})();

/**
 * Their emblem, `d` across with its middle at (cx, cy), in pixels. `disc`
 * lays their green under it (for white paint); on the green panel it is
 * left off. `mono` is the white parts alone.
 */
function emblem(cx, cy, d, { disc = false, mono = false } = {}) {
  const c = COLORS;
  const k = d / CIRCLE.d;
  const at = `translate(${(cx - CIRCLE.cx * k).toFixed(1)} ${(cy - CIRCLE.cy * k).toFixed(1)}) scale(${k.toFixed(5)})`;
  return [
    disc
      ? `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${((d / 2) * 1.04).toFixed(1)}" fill="${c.green}"/>`
      : "",
    `<g transform="${at}"><g fill="#ffffff">${WHITE}</g>${mono ? "" : `<g fill="${c.navy}">${NAVY}</g>`}</g>`,
  ].join("");
}

/** FARAS fitted in a box (pixels), never stretched; `align` left or centre. */
function word(fonts, box, fill, align = "left") {
  const font = fonts[WORD_FONT];
  const tracking = 0.02;
  const a = aspectOf(font, "FARAS", tracking);
  const height = Math.min(box.h, box.w / a);
  const width = height * a;
  const x = align === "left" ? box.x : box.x + (box.w - width) / 2;
  const d = line(font, "FARAS", {
    x,
    y: box.y + (box.h - height) / 2,
    height,
    tracking,
  });
  return { svg: `<path d="${d}" fill="${fill}"/>`, width };
}

// ---- the car ---------------------------------------------------------------------------

/**
 * A rounded rectangle in side space (z along the car, y up), as points:
 * `front` is the radius of the two corners at the nose end, `back` of the
 * two at the tail end.
 */
function panelOutline(z0, z1, y0, y1, front, back) {
  const pts = [];
  const arc = (cz, cy, r, from, to) => {
    const steps = 14;
    for (let i = 0; i <= steps; i++) {
      const t = from + ((to - from) * i) / steps;
      pts.push([cz + r * Math.cos(t), cy + r * Math.sin(t)]);
    }
  };
  const P = Math.PI;
  arc(z1 - back, y1 - back, back, P / 2, 0); // top, tail end
  arc(z1 - back, y0 + back, back, 0, -P / 2); // bottom, tail end
  arc(z0 + front, y0 + front, front, -P / 2, -P); // bottom, nose end
  arc(z0 + front, y1 - front, front, P, P / 2); // top, nose end
  return pts;
}

export default function faras({ k, fonts }) {
  const { L } = k;
  const c = COLORS;

  // The panel: under the window line, from just behind the front door's
  // leading edge to the back door's trailing edge, down to the doors' foot.
  const y1 = L.belt - 0.03;
  const y0 = L.door.y0 + 0.02;
  const h = y1 - y0;
  const z0 = L.door.z0 + 0.04;
  const z1 = L.door.z1 - 0.02;
  const outline = panelOutline(z0, z1, y0, y1, 0.05, Math.min(h * 0.42, 0.26));
  const panel = ["left", "right"]
    .map((view) =>
      k.inView(view, `<path d="${pathOf(outline, true)}" fill="${c.green}"/>`),
    )
    .join("");

  // The emblem toward the front, FARAS behind it, both upright in pixels.
  const d = h * 0.78;
  const zE = z0 + h * 0.12 + d / 2;
  const yC = (y0 + y1) / 2;
  const marks = ["left", "right"]
    .map((view) => {
      const s = k.scale(view);
      const [cx, cy] = k.pt[view](zE, yC);
      const text = k.boxPx(
        view,
        zE + d / 2 + h * 0.14,
        yC + h * 0.17,
        z1 - h * 0.3,
        yC - h * 0.17,
      );
      return k.pixels(
        view,
        emblem(cx, cy, d * s) + word(fonts, text, "#ffffff", "centre").svg,
      );
    })
    .join("");

  return { defs: "", body: panel + marks + back(k, fonts) };
}

/**
 * A small green FARAS across the boot or tailgate, on the largest clear
 * paint between the lamps, the plate and the window.
 */
function back(k, fonts) {
  const { L, box } = k;
  const r = k.clearRect("back", box.xmin, box.xmax, L.sill, L.belt + 0.05);
  if (!r || r.y1 - r.y0 < 0.08 || r.z1 - r.z0 < 0.4) return "";
  const b = k.boxPx("back", r.z0, r.y1, r.z1, r.y0);
  const capped = k.cap(b, 0.11 * k.scale("back"));
  const w = Math.min(capped.w, 0.6 * k.scale("back"));
  return k.pixels(
    "back",
    word(
      fonts,
      { ...capped, x: capped.x + (capped.w - w) / 2, w },
      COLORS.green,
      "centre",
    ).svg,
  );
}

// ---- the logo --------------------------------------------------------------------------

/** Their lockup: the emblem on its green disc, FARAS beside it. */
export function logo({ fonts, mono }) {
  const c = COLORS;
  const w = 1200;
  const h = 420;
  const d = h - 40;
  const text = word(
    fonts,
    { x: 20 + d + 50, y: h * 0.31, w: w - d - 100, h: h * 0.38 },
    mono ? "#ffffff" : c.green,
  );
  const used = 20 + d + 50 + text.width + 20;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${used.toFixed(0)}" height="${h}" viewBox="0 0 ${used.toFixed(0)} ${h}">
    ${emblem(20 + d / 2, h / 2, d, { disc: !mono, mono })}
    ${text.svg}
  </svg>`;
}
