#!/usr/bin/env node
/**
 * The Pelican chart the trainers, thumbnails and sign pages read: both charts
 * side by side in one picture, `public/assets/road-signs/road-signs.v4.svg`
 * (3072x1080). Chart 1 (warning, regulatory, `road-signs.v2.svg`, 1920x1080)
 * sits at x 0 as drawn; chart 2 (information, `road-signs-2.v1.svg`,
 * 1750x1750) has its outer margin cut (`viewBox`) and is scaled by 8/11 to
 * 1152x1080 beside it, so both charts fill the same height. One picture keeps every
 * region a percentage of one image, so nothing that crops a sign needs to
 * know there are two charts.
 *
 * Each chart goes in as a nested <svg> with its ids prefixed, so gradients
 * and masks never clash, and long decimals are cut to two places (never
 * inside a transform, where a small scale is the whole picture).
 *
 *   npm run build:signs-chart
 *
 * Re-run when either chart is redrawn, then re-measure the regions and crops
 * (`app/data/road-signs-pelican.json`, `app/data/road-sign-crops.json`) and
 * bump the file's version (v4 → v5) everywhere it is named.
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const DIR = path.join(process.cwd(), "public/assets/road-signs");
const OUT = path.join(DIR, "road-signs.v4.svg");

const MERGED = { width: 3072, height: 1080 };
const CHARTS = [
  {
    prefix: "c1",
    file: "road-signs.v2.svg",
    x: 0,
    y: 0,
    width: 1920,
    height: 1080,
  },
  {
    prefix: "c2",
    file: "road-signs-2.v1.svg",
    x: 1920,
    y: 0,
    width: 1152,
    height: 1080,
    viewBox: "80 130 1584 1485",
  },
];

function inner(chart) {
  const svg = readFileSync(path.join(DIR, chart.file), "utf8");
  const open = svg.match(/<svg\b[^>]*>/);
  if (!open) throw new Error(`${chart.file}: no <svg> tag`);
  const viewBox = chart.viewBox ?? open[0].match(/viewBox="([^"]+)"/)?.[1];
  if (!viewBox) throw new Error(`${chart.file}: no viewBox`);
  const body = svg
    .slice(open.index + open[0].length, svg.lastIndexOf("</svg>"))
    .replace(/\bid="([^"]+)"/g, `id="${chart.prefix}-$1"`)
    .replace(/url\(#([^)]+)\)/g, `url(#${chart.prefix}-$1)`)
    .replace(/href="#([^"]+)"/g, `href="#${chart.prefix}-$1"`)
    // Two decimal places is a hundredth of a pixel: plenty, and a third
    // smaller. Not in a transform: a pattern scales its picture by a
    // thousandth or so, and cut to 0.00 the picture vanished (the bus on
    // the bus stop sign, 2026-12-12).
    .replace(
      /(\s(?:transform|gradientTransform|patternTransform)="[^"]*")|(\d\.\d\d)\d+/g,
      (all, keep, cut) => keep ?? cut,
    );
  return `<svg x="${chart.x}" y="${chart.y}" width="${chart.width}" height="${chart.height}" viewBox="${viewBox}" fill="none">${body}</svg>`;
}

const merged = [
  `<svg width="${MERGED.width}" height="${MERGED.height}" viewBox="0 0 ${MERGED.width} ${MERGED.height}" fill="none" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">`,
  `<rect width="${MERGED.width}" height="${MERGED.height}" fill="white"/>`,
  ...CHARTS.map(inner),
  "</svg>",
  "",
].join("\n");

writeFileSync(OUT, merged);
console.log(
  `${path.relative(process.cwd(), OUT)}: ${(merged.length / 1024).toFixed(0)} KB`,
);
