/**
 * Builds each sponsoring school's paint for every board car, and its logo.
 *
 * A school is a brand file, scripts/sponsor-art/<id>.json: its colours, its
 * wordmark and tagline, and a style (scripts/sponsor-art/styles/<style>.mjs).
 * The style draws the paint for each car from that car's measured landmarks
 * (public/assets/board/sponsors/<car>-wrap.json), so it fits a saloon, a
 * hatchback, a wagon, a pickup and an SUV alike.
 *
 * A school's own designer can paint a car by hand instead, on that car's
 * template (public/assets/board/sponsors/<car>-template.svg), saved as
 * scripts/sponsor-art/<id>/<car>.png or .svg: it replaces the style for that car.
 *
 * Writes seed/fixtures/liveries/<id>/:
 *   <car>-wrap5-hi.webp, -wrap5-lo.webp  the paint, for strong and weak phones (near-lossless).
 *                                    "wrap5" goes with the cars' paint layout of 2026-12-21: a
 *                                    new layout means new names, so no cache pairs old art
 *                                    with new cars.
 *   topboard.webp                      the name board on the car's roof
 *   logo.webp                          the lockup in colour, transparent
 *   logo-mono.webp                     the lockup in white, for brass and board paint
 *
 * Every picture is saved by `saveCrisp` (sponsor-art/encode.mjs): near-lossless
 * or lossless WebP, whichever is smaller.
 *
 * A brand file with `"promo": true` is a company's exclusive livery, not a
 * school's (owner, 2026-12-04: Faras): it is written to
 * seed/fixtures/promos/<id>/ instead, for only the vehicles its `cars` lists,
 * with no room art and no roof board. A brand file's `folder` names its
 * output folder when it is not the file's own name (Gonasi has two brand
 * files, its promotion's and its school's, both written to `gonasi/`).
 *
 * Run:  node scripts/build-sponsor-art.mjs [id ...] [--style <style>] [--out <dir>] [--cars saloon,suv] [--brands <dir>]
 *       (every school and car if none given; --style and --out try another
 *       style without touching the files the board loads)
 */
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import sharp from "sharp";

import { saveCrisp } from "./sponsor-art/encode.mjs";
import { kit, loadFont, lockup } from "./sponsor-art/lib.mjs";

const ROOT = process.cwd();
const ART = path.join(ROOT, "scripts/sponsor-art");
// Brand files: the repo's, or `--brands <dir>` for ones kept out of it (a
// cold email's school, `npm run outreach:shots`).
const SRC = option("brands") ? path.resolve(option("brands")) : ART;
const FONTS = path.join(ART, "fonts");
// The cars' shared wrap layouts and templates (part of the car models).
const ASSETS = path.join(ROOT, "public/assets/board/sponsors");
// Each school's art: published to Supabase Storage with
// `npm run livery:publish <id>`, never served from the app.
const LIVERIES = path.join(ROOT, "seed/fixtures/liveries");
// A company's exclusive livery: a promotion's art (`npm run promo:publish`).
const PROMOS = path.join(ROOT, "seed/fixtures/promos");
export const CARS = [
  "saloon",
  "hatchback",
  "wagon",
  "pickup",
  "suv",
  "van",
  "lorry",
  "crossover",
];

function option(name) {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
}
const flags = new Set(["--style", "--out", "--cars", "--brands"]);
const ids = process.argv
  .slice(2)
  .filter((a, i, all) => !a.startsWith("--") && !flags.has(all[i - 1]));
const schools = ids.length
  ? ids
  : readdirSync(SRC)
      .filter((f) => f.endsWith(".json"))
      .map((f) => f.replace(/\.json$/, ""));
const outFor = (brand) =>
  path.resolve(option("out") ?? (brand.promo ? PROMOS : LIVERIES));
const carsFor = (brand) => option("cars")?.split(",") ?? brand.cars ?? CARS;

const fontCache = new Map();
function fontsFor(brand) {
  const names = [
    ...(brand.fonts ?? []),
    brand.wordmark?.font,
    brand.tagline?.font,
  ].filter(Boolean);
  const fonts = {};
  for (const name of names) {
    if (!fontCache.has(name)) fontCache.set(name, loadFont(FONTS, name));
    fonts[name] = fontCache.get(name);
  }
  return fonts;
}

const input = (source) =>
  typeof source === "string" && source.trimStart().startsWith("<")
    ? Buffer.from(source)
    : source;

async function paintFor(id, brand, fonts, car, styleName) {
  const own = ["svg", "png"]
    .map((ext) => path.join(SRC, id, `${car}.${ext}`))
    .find(existsSync);
  if (own && !option("style")) return own;
  const layout = JSON.parse(
    readFileSync(path.join(ASSETS, `${car}-wrap.json`), "utf8"),
  );
  const style = await import(pathToFileURL(designFile(brand, styleName)).href);
  const k = kit(layout, fonts);
  const { defs, body } = style.default({ k, brand, fonts });
  return k.svg(defs, body, {
    shade: designFile(brand, styleName).includes("/styles/"),
  });
}

/**
 * A school's pictures for the classroom walls: `banner-hi.webp` and
 * `banner-lo.webp` (3.2 x 0.6 m on the wall), and `poster-<id>.webp`.
 */
async function roomArt(brand, fonts, dir) {
  // A promotion wears a car only: no classroom art and no roof board.
  if (brand.promo) return;
  // A school on a style with `"roofBoard": true` gets a plain name board:
  // its lockup on white (a cold email's school, `npm run outreach:shots`).
  // With `"logo": "<file>"` (beside its brand file) the board carries the
  // school's own logo: alone when the logo is wide (it holds the name), else
  // on the left of the lockup.
  // The same plate, wide, is its classroom banner, and tall, its poster.
  if (brand.roofBoard && (!brand.design || option("style"))) {
    await saveCrisp(
      await plate(brand, fonts, 1350, 450, 1024),
      path.join(dir, "topboard.webp"),
    );
    await saveCrisp(
      await plate(brand, fonts, 4096, 768, 4096),
      path.join(dir, "banner-hi.webp"),
    );
    await saveCrisp(
      await plate(brand, fonts, 1024, 1418, 1024),
      path.join(dir, "poster-logo.webp"),
    );
  }
  if (!brand.design || option("style")) return;
  const design = await import(pathToFileURL(path.join(SRC, brand.design)).href);
  if (design.banner) {
    const svg = Buffer.from(design.banner({ fonts }));
    for (const [name, size] of [
      ["hi", 4096],
      ["lo", 2048],
    ]) {
      const png = await sharp(svg, { density: 144 })
        .resize(size, Math.round((size * 384) / 2048), { fit: "fill" })
        .flatten({ background: "#ffffff" })
        .png()
        .toBuffer();
      await saveCrisp(png, path.join(dir, `banner-${name}.webp`));
    }
  }
  for (const poster of design.posters?.({ fonts }) ?? []) {
    const png = await sharp(Buffer.from(poster.svg), { density: 72 })
      .resize({ width: 1024 })
      .flatten({ background: "#ffffff" })
      .png()
      .toBuffer();
    await saveCrisp(png, path.join(dir, `poster-${poster.id}.webp`));
  }
  // The name board on the car's roof (app/components/board/top-board.ts).
  if (design.topBoard) {
    const png = await sharp(Buffer.from(design.topBoard({ fonts })), {
      density: 72,
    })
      .resize({ width: 1024 })
      .flatten({ background: "#ffffff" })
      .png()
      .toBuffer();
    await saveCrisp(png, path.join(dir, "topboard.webp"));
  }
}

/**
 * A school on a style's name plate, w x h on white, written `width` wide:
 * its logo and lockup. A wide logo (it holds the name) stands alone; else
 * the logo sits beside the lockup, or above it on a tall plate.
 */
async function plate(brand, fonts, w, h, width) {
  const pad = Math.round(Math.min(w, h) * 0.11);
  const tall = h > w;
  const layers = [];
  let text = {
    x: pad * 1.4,
    y: pad,
    w: w - pad * 2.8,
    h: h - pad * 2,
  };
  if (brand.logo) {
    const logo = sharp(path.join(SRC, brand.logo)).trim();
    const { info } = await logo
      .clone()
      .png()
      .toBuffer({ resolveWithObject: true });
    const wide = info.width / info.height > 2.2 || brand.logoOnly;
    const box = wide
      ? { w: w - 2 * pad, h: h - 2 * pad }
      : tall
        ? { w: w - 2 * pad, h: Math.round(h * 0.55) }
        : { w: h - 2 * pad, h: h - 2 * pad };
    const fitted = await logo
      .resize({ width: box.w, height: box.h, fit: "inside" })
      .png()
      .toBuffer({ resolveWithObject: true });
    const { width: lw, height: lh } = fitted.info;
    layers.push({
      input: fitted.data,
      left:
        wide || tall
          ? Math.round((w - lw) / 2)
          : pad + Math.round((box.w - lw) / 2),
      top:
        tall && !wide
          ? pad + Math.round((box.h - lh) / 2)
          : Math.round((h - lh) / 2),
    });
    text = wide
      ? null
      : tall
        ? { x: pad, y: pad * 2 + box.h, w: w - 2 * pad, h: h - box.h - pad * 3 }
        : { x: h, y: pad * 1.2, w: w - h - pad, h: h - pad * 2.4 };
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#ffffff"/>${text ? lockup(brand, fonts, text) : ""}</svg>`;
  // Composited at full size first: sharp resizes before it composites.
  const full = await sharp(Buffer.from(svg), { density: 72 })
    .composite(layers)
    .flatten({ background: "#ffffff" })
    .png()
    .toBuffer();
  return sharp(full).resize({ width }).png().toBuffer();
}

/**
 * Where a school's paint is drawn: its own design (`design` in its brand
 * file, a copy of its real car), or one of our styles.
 */
function designFile(brand, styleName) {
  return !option("style") && brand.design
    ? path.join(SRC, brand.design)
    : path.join(ART, "styles", `${styleName}.mjs`);
}

async function logoOf(brand, fonts, on) {
  // The white logo is painted large on the board and engraved on the plates,
  // so it is kept at twice the size of the colour one.
  const size =
    on === "mono" ? { width: 2048, height: 888 } : { width: 1024, height: 444 };
  if (brand.design) {
    const design = await import(
      pathToFileURL(path.join(SRC, brand.design)).href
    );
    if (design.logo) {
      return sharp(Buffer.from(design.logo({ fonts, mono: on === "mono" })), {
        density: 144,
      })
        .resize({ ...size, fit: "inside" })
        .png()
        .toBuffer();
    }
  }
  const w = 1200;
  const h = 520;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${lockup(brand, fonts, { x: 30, y: 30, w: w - 60, h: h - 60 }, { on })}</svg>`;
  return sharp(Buffer.from(svg), { density: 144 })
    .resize({ ...size, fit: "inside" })
    .png()
    .toBuffer();
}

for (const id of schools) {
  const brand = JSON.parse(readFileSync(path.join(SRC, `${id}.json`), "utf8"));
  const fonts = fontsFor(brand);
  const styleName = option("style") ?? brand.style ?? "sweep";
  // `folder` names the output when one partner has two brand files (Gonasi:
  // its promotion, and its school's livery, both "gonasi").
  const dir = path.join(outFor(brand), brand.folder ?? id);
  const cars = carsFor(brand);
  mkdirSync(dir, { recursive: true });

  for (const car of cars) {
    const art = await paintFor(id, brand, fonts, car, styleName);
    const { width, height } = JSON.parse(
      readFileSync(path.join(ASSETS, `${car}-wrap.json`), "utf8"),
    ).atlas;
    const full = await sharp(input(art), { density: 72 })
      .resize(width, height, { fit: "fill" })
      .flatten({ background: brand.colors.base })
      .png()
      .toBuffer();
    // The board's copies: the full picture for the learner's car on strong
    // phones, half for weak ones and the line-up. See `saveCrisp`.
    await saveCrisp(full, path.join(dir, `${car}-wrap5-hi.webp`));
    const half = await sharp(full)
      .resize(width / 2, height / 2, { kernel: "lanczos3" })
      .png()
      .toBuffer();
    await saveCrisp(half, path.join(dir, `${car}-wrap5-lo.webp`));
  }

  // The classroom's walls (app/lib/board/room.ts): a banner and posters, when
  // the school's design draws them.
  await roomArt(brand, fonts, dir);

  await saveCrisp(
    await logoOf(brand, fonts, "light"),
    path.join(dir, "logo.webp"),
  );
  // A promotion carries one logo (the colour one).
  if (!brand.promo) {
    await saveCrisp(
      await logoOf(brand, fonts, "mono"),
      path.join(dir, "logo-mono.webp"),
    );
  }
  console.log(
    id,
    brand.design && !option("style") ? brand.design : styleName,
    "->",
    path.relative(ROOT, dir),
    cars.join(", "),
  );
}
