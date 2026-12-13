/**
 * Dresses Rocketbox's Police_Male_01 as a Kenyan traffic officer for the
 * drill's arm signals (owner, 2026-12-13: "the police should look like
 * kenyan police"). The avatar ships as an Afghan officer, so this repaints
 * its textures, nothing in its mesh:
 *
 * - the uniform the National Police Service wears now (2026): a light sky
 *   blue shirt and navy trousers, the Kenyan flag on the sleeve and a plain
 *   patch on the other (never the real emblem), a navy cap;
 * - a lime reflective vest with two silver bands, POLICE on the back;
 * - the face, ears and neck of another Rocketbox man (Construction_Male_03,
 *   MIT): every Rocketbox head shares one texture layout, so his skin is
 *   painted onto this head, the cap kept.
 *
 * Positions are fractions of the texture (u from the left, v from the top),
 * read off the 2048 px sources. Run by `build-drill-people.mjs`; writes PNGs
 * to a scratch folder and returns the files to use in place of the TGAs.
 */
import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";

import sharp from "sharp";

const SHIRT = [128, 172, 222];
const NAVY = [28, 39, 64];
const VEST = [206, 232, 42];
const BAND = [214, 218, 224];

/** The texture's regions (u0, v0, u1, v1). */
const R = {
  trousers: [
    [0, 0, 0.305, 0.41],
    [0.715, 0, 1, 0.41],
  ],
  shirt: [
    [0.305, 0, 0.665, 0.79],
    [0, 0.41, 0.33, 0.84],
    [0.67, 0.41, 1, 0.84],
  ],
  /** The torso: the back runs from the waist (v 0) up to the shoulders. */
  vestBack: [0.318, 0.015, 0.655, 0.3],
  vestFront: [0.318, 0.405, 0.655, 0.705],
  flag: [0.112, 0.505, 0.178, 0.545],
  patch: [0.825, 0.495, 0.88, 0.55],
};

const inside = (b, u, v) => u >= b[0] && u < b[2] && v >= b[1] && v < b[3];
const lum = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;

/** Paints `to` with the light and folds of the cloth it replaces. */
function tint(px, i, to, ref) {
  const k = Math.min(1.6, lum(px[i], px[i + 1], px[i + 2]) / ref);
  for (let c = 0; c < 3; c++) px[i + c] = Math.min(255, to[c] * k);
}

/** A texture's pixels (sharp reads no TGA, so `sips` makes a PNG first). */
async function rawOf(file) {
  const png = `${file}.${process.pid}.png`;
  const into = join(tmpdir(), basename(png));
  execFileSync("sips", ["-s", "format", "png", file, "--out", into], {
    stdio: "ignore",
  });
  try {
    const { data, info } = await sharp(into)
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    return { px: data, w: info.width, h: info.height };
  } finally {
    rmSync(into, { force: true });
  }
}

/** The Kenyan flag, drawn plainly: stripes, white edges, the shield. */
function flagSvg(w, h) {
  const s = h / 10;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <rect width="${w}" height="${h}" fill="#ffffff"/>
  <rect width="${w}" height="${3 * s}" fill="#000000"/>
  <rect y="${3.5 * s}" width="${w}" height="${3 * s}" fill="#bb0000"/>
  <rect y="${7 * s}" width="${w}" height="${3 * s}" fill="#006600"/>
  <ellipse cx="${w / 2}" cy="${h / 2}" rx="${h * 0.16}" ry="${h * 0.38}" fill="#bb0000" stroke="#000" stroke-width="${s * 0.5}"/>
  <ellipse cx="${w / 2}" cy="${h / 2}" rx="${h * 0.05}" ry="${h * 0.14}" fill="#ffffff"/>
</svg>`;
}

/** Text drawn into the vest, turned as the texture needs. */
function textSvg(w, h, text, turn) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <g transform="rotate(${turn} ${w / 2} ${h / 2})">
    <text x="50%" y="54%" text-anchor="middle" dominant-baseline="middle"
      font-family="Arial, Helvetica, sans-serif" font-weight="700"
      font-size="${h * 0.72}" letter-spacing="${h * 0.06}" fill="#13213f">${text}</text>
  </g>
</svg>`;
}

async function body(dir, scratch) {
  const { px, w, h } = await rawOf(join(dir, "m220_body_color.tga"));
  let refSum = 0;
  let refN = 0;
  for (let y = 0; y < h; y += 4) {
    for (let x = 0; x < w; x += 4) {
      const u = x / w;
      const v = y / h;
      if (!R.shirt.some((b) => inside(b, u, v))) continue;
      const i = (y * w + x) * 3;
      refSum += lum(px[i], px[i + 1], px[i + 2]);
      refN++;
    }
  }
  const ref = refSum / refN;
  const bandsBack = [0.07, 0.115];
  const bandsFront = [0.6, 0.645];
  const BAND_H = 0.016;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3;
      const r = px[i];
      const g = px[i + 1];
      const b = px[i + 2];
      const l = lum(r, g, b);
      // Skin, boots, the belt and buttons keep their colours.
      const cloth = b >= r - 4 && l > 24 && l < 200;
      if (!cloth) continue;
      const u = x / w;
      const v = y / h;
      const inVest = inside(R.vestBack, u, v) || inside(R.vestFront, u, v);
      if (inVest) {
        const bands = inside(R.vestBack, u, v) ? bandsBack : bandsFront;
        const onBand = bands.some((c) => Math.abs(v - c) < BAND_H / 2);
        tint(px, i, onBand ? BAND : VEST, ref);
      } else if (R.trousers.some((bx) => inside(bx, u, v))) {
        tint(px, i, NAVY, ref);
      } else if (R.shirt.some((bx) => inside(bx, u, v))) {
        tint(px, i, SHIRT, ref);
      }
    }
  }
  const at = (b) => ({
    left: Math.round(b[0] * w),
    top: Math.round(b[1] * h),
    width: Math.round((b[2] - b[0]) * w),
    height: Math.round((b[3] - b[1]) * h),
  });
  const flag = at(R.flag);
  const patch = at(R.patch);
  const back = at(R.vestBack);
  const front = at(R.vestFront);
  const label = (box, v0, v1, text, turn) => {
    const width = box.width;
    const height = Math.round((v1 - v0) * h);
    return {
      input: Buffer.from(textSvg(width, height, text, turn)),
      left: box.left,
      top: Math.round(v0 * h),
    };
  };
  const file = join(scratch, "m220_body_color.png");
  await sharp(px, { raw: { width: w, height: h, channels: 3 } })
    .composite([
      {
        input: Buffer.from(flagSvg(flag.width, flag.height)),
        left: flag.left,
        top: flag.top,
      },
      {
        input: Buffer.from(
          `<svg xmlns="http://www.w3.org/2000/svg" width="${patch.width}" height="${patch.height}"><circle cx="50%" cy="50%" r="46%" fill="#1c2740" stroke="#d6b84a" stroke-width="${patch.width * 0.07}"/></svg>`,
        ),
        left: patch.left,
        top: patch.top,
      },
      // The back is upside down in the texture (its waist at the top).
      label(back, 0.175, 0.245, "POLICE", 180),
      label(front, 0.47, 0.5, "POLICE", 0),
    ])
    .png()
    .toFile(file);
  return file;
}

async function head(dir, faceDir, scratch) {
  const cop = await rawOf(join(dir, "m220_head_color.tga"));
  const face = await rawOf(join(faceDir, "m102_head_color.tga"));
  const copN = await rawOf(join(dir, "m220_head_normal.tga"));
  const faceN = await rawOf(join(faceDir, "m102_head_normal.tga"));
  const { w, h } = cop;
  const out = Buffer.from(cop.px);
  const outN = Buffer.from(copN.px);
  let refSum = 0;
  let refN = 0;
  const isCap = (i) => {
    const r = cop.px[i];
    const b = cop.px[i + 2];
    return b > r + 14;
  };
  for (let i = 0; i < w * h * 3; i += 3) {
    if (!isCap(i)) continue;
    refSum += lum(cop.px[i], cop.px[i + 1], cop.px[i + 2]);
    refN++;
  }
  const ref = refSum / Math.max(1, refN);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3;
      if (isCap(i)) {
        tint(out, i, NAVY, ref * 0.9);
        continue;
      }
      // Everything else (skin, hair, eyes, teeth) is the other man's.
      out[i] = face.px[i];
      out[i + 1] = face.px[i + 1];
      out[i + 2] = face.px[i + 2];
      const j =
        (Math.floor((y * copN.h) / h) * copN.w + Math.floor((x * copN.w) / w)) *
        3;
      outN[j] = faceN.px[j];
      outN[j + 1] = faceN.px[j + 1];
      outN[j + 2] = faceN.px[j + 2];
    }
  }
  const colour = join(scratch, "m220_head_color.png");
  const normal = join(scratch, "m220_head_normal.png");
  await sharp(out, { raw: { width: w, height: h, channels: 3 } })
    .png()
    .toFile(colour);
  await sharp(outN, {
    raw: { width: copN.w, height: copN.h, channels: 3 },
  })
    .png()
    .toFile(normal);
  return { colour, normal };
}

/**
 * The officer's dressed textures, by the source file each one replaces.
 * `faceDir` holds Construction_Male_03's head textures.
 */
export async function dressKenyaTraffic(dir, faceDir, scratch) {
  const h = await head(dir, faceDir, scratch);
  return {
    "m220_body_color.tga": await body(dir, scratch),
    "m220_head_color.tga": h.colour,
    "m220_head_normal.tga": h.normal,
  };
}
