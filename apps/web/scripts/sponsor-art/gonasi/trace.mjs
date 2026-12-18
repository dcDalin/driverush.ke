/**
 * Traces Gonasi's logo (logo.jpg, their lockup on white, 2480 square): the
 * coral G, the teal notch cut from its top right, and the navy "Gonasi"
 * wordmark under them. Their colours are exact on the file and match their
 * site's own (`--primary` #f74d40, `--secondary` #20c9d0, navy #0f172a).
 *
 * Each colour is picked out by its nearest ink, its edges smoothed, and
 * potrace turns it into outlines. The wordmark is traced too, not set:
 * their face is a paid one, so the letters are their own logo's.
 *
 * Writes gonasi.svg beside this file, with three parts (coral, teal, navy),
 * each with its box in the traced picture's pixels (the logo twice
 * enlarged), and the boxes of the mark (`data-mark`) and the word
 * (`data-word`): design.mjs places each by its own box. Run again when
 * Gonasi sends their artwork files:
 *   node scripts/sponsor-art/gonasi/trace.mjs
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
const K = 2; // enlarged before tracing
const scratch = mkdtempSync(path.join(tmpdir(), "gonasi-trace-"));

const meta = await sharp(LOGO).metadata();
const { data, info } = await sharp(LOGO)
  .resize({ width: meta.width * K, kernel: "lanczos3" })
  .removeAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
const w = info.width;
const h = info.height;

// Each pixel is the nearest of the logo's inks, sampled off it.
const INKS = {
  paper: [255, 255, 255],
  coral: [247, 77, 64],
  teal: [32, 201, 208],
  navy: [15, 23, 42],
};
function nearest(r, g, b) {
  let best = "paper";
  let d = Infinity;
  for (const [name, [R, G, B]] of Object.entries(INKS)) {
    const e = (r - R) ** 2 + (g - G) ** 2 + (b - B) ** 2;
    if (e < d) [best, d] = [name, e];
  }
  return best;
}

function maskOf(ink) {
  const m = new Uint8Array(w * h);
  for (let i = 0; i < m.length; i++) {
    m[i] = nearest(data[i * 3], data[i * 3 + 1], data[i * 3 + 2]) === ink;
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

const union = (a, b) => {
  const x0 = Math.min(a[0], b[0]);
  const y0 = Math.min(a[1], b[1]);
  const x1 = Math.max(a[0] + a[2], b[0] + b[2]);
  const y1 = Math.max(a[1] + a[3], b[1] + b[3]);
  return [x0, y0, x1 - x0, y1 - y0];
};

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
    String(K * K * 20),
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

const coral = await smooth(maskOf("coral"), K * 0.6);
const teal = await smooth(maskOf("teal"), K * 0.6);
const navy = await smooth(maskOf("navy"), K * 0.6);
const mark = union(boxOf(coral), boxOf(teal));
const word = boxOf(navy);

writeFileSync(
  path.join(HERE, "gonasi.svg"),
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" data-mark="${mark.join(" ")}" data-word="${word.join(" ")}">
<!-- Traced from logo.jpg by trace.mjs: Gonasi's coral G, its teal notch and the navy wordmark. -->
<rect width="${w}" height="${h}" fill="#ffffff"/>
<g fill="#f74d40">${trace(coral, "coral")}</g>
<g fill="#20c9d0">${trace(teal, "teal")}</g>
<g fill="#0f172a">${trace(navy, "navy")}</g>
</svg>
`,
);
console.log(
  `gonasi.svg ${w} x ${h}, mark ${mark.join(" ")}, word ${word.join(" ")}`,
);
