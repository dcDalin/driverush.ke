/**
 * Traces Precision Automotive's wordmark off their site's logo
 * (site-logo.svg, from precisionkenya.com): "PRECISION" in their own
 * rounded, cut face, and "AUTOMOTIV" under it. The site's file is itself a
 * rough auto-trace (200 x 55, wobbly edges), so it is drawn large, its
 * edges smoothed, and potrace turns each line into clean outlines.
 *
 * The P mark is not traced: it sits on an isometric grid (every edge
 * upright or at 30 degrees), so design.mjs draws it exactly from its
 * corners, measured off reference-logo.jpg.
 *
 * Writes precision.svg beside this file with two parts, `word` and `sub`,
 * and their boxes (`data-word`, `data-sub`) in the traced picture's pixels.
 * Run again when Precision sends their artwork files:
 *   node scripts/sponsor-art/precision/trace.mjs
 * Needs potrace (brew install potrace).
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import sharp from "sharp";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LOGO = path.join(HERE, "site-logo.svg");
const scratch = mkdtempSync(path.join(tmpdir(), "precision-trace-"));

// 200 x 55 drawn at 24x: 4800 x 1320.
const { data, info } = await sharp(LOGO, { density: 72 * 24 })
  .flatten({ background: "#ffffff" })
  .greyscale()
  .raw()
  .toBuffer({ resolveWithObject: true });
const w = info.width;
const h = info.height;

/** Dark ink right of the mark (the mark ends at about 18% of the width). */
function inkMask(x0, y0, x1, y1) {
  const m = new Uint8Array(w * h);
  for (let y = Math.round(y0 * h); y < Math.round(y1 * h); y++) {
    for (let x = Math.round(x0 * w); x < Math.round(x1 * w); x++) {
      m[y * w + x] = data[y * w + x] < 110 ? 1 : 0;
    }
  }
  return m;
}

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
  for (let i = 0; i < m.length; i++) pgm[i] = m[i] ? 0 : 255;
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
    "200",
    "-a",
    "1.0",
    "-O",
    "0.6",
    "-u",
    "1",
    "-o",
    svgFile,
  ]);
  const svg = readFileSync(svgFile, "utf8");
  const transform = /<g transform="([^"]+)"/.exec(svg)[1];
  const d = [...svg.matchAll(/ d="([^"]+)"/g)].map((x) => x[1]).join(" ");
  return `<g id="${name}" transform="${transform}"><path d="${d}" fill-rule="evenodd"/></g>`;
}

// PRECISION: the upper band; AUTOMOTIV: the lower one.
const word = await smooth(inkMask(0.2, 0.2, 1, 0.66), 6);
const sub = await smooth(inkMask(0.2, 0.66, 1, 0.95), 3);
const wordBox = boxOf(word);
const subBox = boxOf(sub);

writeFileSync(
  path.join(HERE, "precision.svg"),
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" data-word="${wordBox.join(" ")}" data-sub="${subBox.join(" ")}">
<!-- Traced from site-logo.svg by trace.mjs: Precision Automotive's PRECISION and AUTOMOTIV. -->
<rect width="${w}" height="${h}" fill="#ffffff"/>
<g fill="#000000">${trace(word, "word")}</g>
<g fill="#000000">${trace(sub, "sub")}</g>
</svg>
`,
);
console.log(
  `precision.svg ${w} x ${h}, word ${wordBox.join(" ")}, sub ${subBox.join(" ")}`,
);
