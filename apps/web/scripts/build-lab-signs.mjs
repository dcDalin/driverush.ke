#!/usr/bin/env node
/**
 * `npm run build:lab-signs`: the faces of the chart signs that stand on the
 * theory labs' roads (`world3d/chart-sign.tsx`), cut from the merged chart
 * (`public/assets/road-signs/road-signs.v4.svg`) at each sign's measured
 * crop, so a lab never loads the 1.8 MB chart for one sign.
 *
 * Each face is drawn at three times the chart's size, cut, and its white
 * surround made clear by a flood from the edges (a triangle or a disc keeps
 * its own outline; the white inside a sign, walled in by its border, stays).
 * Written as WebP with a hash of its contents in the name (cached a year) to
 * `public/assets/lesson/world/`, and listed with its size, name and voice in
 * `app/components/lesson/world3d/lab-signs.gen.ts`.
 *
 * Add a sign to `SIGNS` and run this again; re-run when the chart is redrawn.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import sharp from "sharp";

const root = join(import.meta.dirname, "..");
const CHART = join(root, "public/assets/road-signs/road-signs.v4.svg");
const OUT = join(root, "public/assets/lesson/world");
const GEN = join(root, "app/components/lesson/world3d/lab-signs.gen.ts");
const CHART_SIZE = { width: 3072, height: 1080 };
const SCALE = 3;
/** The face's longest side (px): about 2.5 px a centimetre of a 1 m sign. */
const SIDE = 256;
/** A pixel this close to white, joined to the edge, is the chart's paper. */
const PAPER = 232;

/** The signs the labs stand by their roads, by page slug. */
const SIGNS = [
  "bus-stop",
  "give-way",
  "route-confirmatory-sign-1-15",
  "speed-limit",
  "stop",
];

/**
 * A white rim to put back round a sign, as a share of its longest side: on
 * the chart the STOP plate's white border is the paper round it, cleared
 * with the paper, but the plate on a post has one (Traffic Signs Rules).
 */
const RIM = { stop: 0.04 };

/** Grow a white rim `r` pixels wide round the face's opaque shape. */
function addRim(data, width, height, r) {
  for (let step = 0; step < r; step++) {
    const opaque = new Uint8Array(width * height);
    for (let i = 0; i < width * height; i++) opaque[i] = data[i * 4 + 3] > 127;
    for (let i = 0; i < width * height; i++) {
      if (opaque[i]) continue;
      const x = i % width;
      const near =
        (x > 0 && opaque[i - 1]) ||
        (x < width - 1 && opaque[i + 1]) ||
        (i >= width && opaque[i - width]) ||
        (i < width * (height - 1) && opaque[i + width]);
      if (!near) continue;
      data.set([246, 246, 242, 255], i * 4);
    }
  }
}

// Run by tsx (`npm run build:lab-signs`), so the app's own sign data is read.
const { signPageBySlug } = await import("../app/lib/road-sign-pages.ts");

const W = CHART_SIZE.width * SCALE;
const H = CHART_SIZE.height * SCALE;
const chart = await sharp(CHART, {
  density: 72 * SCALE,
  limitInputPixels: false,
})
  .png()
  .toBuffer();

/** Clear every near-white pixel the edge can reach without crossing colour. */
function clearPaper(data, width, height) {
  const seen = new Uint8Array(width * height);
  const stack = [];
  const paper = (i) =>
    data[i * 4] >= PAPER &&
    data[i * 4 + 1] >= PAPER &&
    data[i * 4 + 2] >= PAPER;
  for (let x = 0; x < width; x++) stack.push(x, (height - 1) * width + x);
  for (let y = 0; y < height; y++) stack.push(y * width, y * width + width - 1);
  while (stack.length) {
    const i = stack.pop();
    if (seen[i] || !paper(i)) continue;
    seen[i] = 1;
    data[i * 4 + 3] = 0;
    const x = i % width;
    if (x > 0) stack.push(i - 1);
    if (x < width - 1) stack.push(i + 1);
    if (i >= width) stack.push(i - width);
    if (i < width * (height - 1)) stack.push(i + width);
  }
}

for (const file of readdirSync(OUT)) {
  if (file.startsWith("sign-")) rmSync(join(OUT, file));
}

const entries = [];
for (const slug of SIGNS) {
  const sign = signPageBySlug(slug);
  if (!sign) throw new Error(`${slug}: no such sign`);
  if (!sign.audioSrc) throw new Error(`${slug}: no voice`);
  const c = sign.crop;
  const box = {
    left: Math.round((c.x / 100) * W),
    top: Math.round((c.y / 100) * H),
    width: Math.round((c.width / 100) * W),
    height: Math.round((c.height / 100) * H),
  };
  // Room for a rim, when the sign gets one: the face shrinks to leave it.
  const rim = Math.round((RIM[slug] ?? 0) * SIDE);
  const inner = SIDE - 2 * rim;
  const fit =
    box.width >= box.height
      ? { width: inner, height: Math.round((inner * box.height) / box.width) }
      : { width: Math.round((inner * box.width) / box.height), height: inner };
  const cut = await sharp(chart)
    .extract(box)
    .resize(fit.width, fit.height)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  clearPaper(cut.data, cut.info.width, cut.info.height);
  const { data, info } = rim
    ? await sharp(cut.data, {
        raw: { width: cut.info.width, height: cut.info.height, channels: 4 },
      })
        .extend({
          top: rim,
          bottom: rim,
          left: rim,
          right: rim,
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        })
        .raw()
        .toBuffer({ resolveWithObject: true })
    : cut;
  if (rim) addRim(data, info.width, info.height, rim);
  const webp = await sharp(data, {
    raw: { width: info.width, height: info.height, channels: 4 },
  })
    .webp({ quality: 85, alphaQuality: 90 })
    .toBuffer();
  const hash = createHash("sha256").update(webp).digest("hex").slice(0, 10);
  const name = `sign-${slug}.${hash}.webp`;
  writeFileSync(join(OUT, name), webp);
  entries.push({
    slug,
    src: `/assets/lesson/world/${name}`,
    width: info.width,
    height: info.height,
    name: sign.name,
    audio: sign.audioSrc,
    kb: Math.round(webp.length / 102.4) / 10,
  });
  console.log(
    `  ${slug.padEnd(32)} ${info.width}x${info.height} ${entries.at(-1).kb} kB`,
  );
}

const body = entries
  .map(
    (e) =>
      `  ${JSON.stringify(e.slug)}: {\n    src: ${JSON.stringify(e.src)},\n    width: ${e.width},\n    height: ${e.height},\n    name: ${JSON.stringify(e.name)},\n    audio: ${JSON.stringify(e.audio)},\n  },`,
  )
  .join("\n");
writeFileSync(
  GEN,
  `// Written by \`npm run build:lab-signs\` (scripts/build-lab-signs.mjs). Do not edit.
/** The chart signs on the labs' roads: each face, its size, its name and voice. */
export const LAB_SIGNS = {
${body}
} as const;

export type LabSignSlug = keyof typeof LAB_SIGNS;
`,
);
// Written in the repository's own style, so the format check passes.
execFileSync("npx", ["prettier", "--write", GEN], {
  cwd: root,
  stdio: "ignore",
});
console.log(`${entries.length} faces, ${GEN.replace(`${root}/`, "")}`);
