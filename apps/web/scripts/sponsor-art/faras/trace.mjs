/**
 * Traces Faras's emblem (logo.jpg, the square logo they sent): on their
 * green, a white ring and a white disc holding a green horse's head, its
 * muzzle drawn in navy lines. The FARAS under it is set in Poppins by
 * design.mjs, so only the emblem is traced.
 *
 * Each colour is picked out of the circle's rows, its edges smoothed, and
 * potrace turns it into outlines.
 *
 * Writes faras.svg beside this file, with two parts (white, navy), each with
 * its box in the traced picture's pixels (the logo five times enlarged), and
 * the circle's own box (`data-circle`): the emblem is placed by its circle.
 * Run again when Faras sends their artwork files:
 *   node scripts/sponsor-art/faras/trace.mjs
 * Needs potrace (brew install potrace).
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import sharp from "sharp";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LOGO = path.join(HERE, "logo.jpg");
const K = 5; // enlarged before tracing
/** The emblem's rows in the logo (the wordmark starts below 390). */
const ROWS = [80, 388];
const scratch = mkdtempSync(path.join(tmpdir(), "faras-trace-"));

const meta = await sharp(LOGO).metadata();
const { data, info } = await sharp(LOGO)
  .resize({ width: meta.width * K, kernel: "lanczos3" })
  .removeAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
const w = info.width;
const h = info.height;

function maskOf(pick) {
  const m = new Uint8Array(w * h);
  for (let y = ROWS[0] * K; y < ROWS[1] * K; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      m[i] = pick(data[i * 3], data[i * 3 + 1], data[i * 3 + 2]) ? 1 : 0;
    }
  }
  return m;
}

/** Smooths a mask's edges and closes small gaps (a blur, then a threshold). */
async function smooth(m, sigma) {
  const grey = Buffer.alloc(m.length);
  for (let i = 0; i < m.length; i++) grey[i] = m[i] ? 255 : 0;
  const out = await sharp(grey, { raw: { width: w, height: h, channels: 1 } })
    .blur(sigma)
    .threshold(128)
    .extractChannel(0)
    .raw()
    .toBuffer();
  return Uint8Array.from(out, (v) => (v > 127 ? 1 : 0));
}

function boxOf(m) {
  let x0 = w;
  let y0 = h;
  let x1 = 0;
  let y1 = 0;
  for (let i = 0; i < m.length; i++) {
    if (!m[i]) continue;
    const x = i % w;
    const y = (i - x) / w;
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  }
  return [x0, y0, x1 - x0, y1 - y0];
}

function trace(m, name) {
  const pgm = Buffer.alloc(m.length);
  for (let i = 0; i < m.length; i++) pgm[i] = m[i] ? 0 : 255; // potrace traces black
  const file = path.join(scratch, `${name}.pgm`);
  writeFileSync(
    file,
    Buffer.concat([Buffer.from(`P5\n${w} ${h}\n255\n`), pgm]),
  );
  const svgFile = path.join(scratch, `${name}.svg`);
  execFileSync("potrace", [
    file,
    "-b",
    "svg",
    "--flat",
    "-t",
    String(K * K * 4),
    "-a",
    "1.0",
    "-O",
    "0.4",
    "-u",
    "1",
    "-o",
    svgFile,
  ]);
  const svg = readFileSync(svgFile, "utf8");
  const transform = /<g transform="([^"]+)"/.exec(svg)[1];
  const d = [...svg.matchAll(/ d="([^"]+)"/g)].map((x) => x[1]).join(" ");
  return `<g id="${name}" data-box="${boxOf(m).join(" ")}" transform="${transform}"><path d="${d}" fill-rule="evenodd"/></g>`;
}

// Each pixel is the nearest of the logo's three colours, sampled off it.
const INKS = {
  green: [2, 158, 51],
  white: [255, 255, 255],
  navy: [24, 56, 72],
};
function nearest(r, g, b) {
  let best = "green";
  let d = Infinity;
  for (const [name, [R, G, B]] of Object.entries(INKS)) {
    const e = (r - R) ** 2 + (g - G) ** 2 + (b - B) ** 2;
    if (e < d) [best, d] = [name, e];
  }
  return best;
}
// The white runs under the navy lines too, so they sit on white with no
// green fringe.
const isWhite = (r, g, b) => nearest(r, g, b) !== "green";
const isNavy = (r, g, b) => nearest(r, g, b) === "navy";

const white = await smooth(maskOf(isWhite), K * 0.6);
const navy = await smooth(maskOf(isNavy), K * 0.45);
const circle = boxOf(white);

writeFileSync(
  path.join(HERE, "faras.svg"),
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" data-circle="${circle.join(" ")}">
<!-- Traced from logo.jpg by trace.mjs: Faras's emblem, its white ring and disc, and the navy muzzle lines. -->
<rect width="${w}" height="${h}" fill="#029e33"/>
<g fill="#ffffff">${trace(white, "white")}</g>
<g fill="#18384a">${trace(navy, "navy")}</g>
</svg>
`,
);
console.log(`faras.svg ${w} x ${h}, circle ${circle.join(" ")}`);
