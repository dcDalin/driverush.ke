#!/usr/bin/env node
/**
 * Capture the site's pictures from `/tools/og` into `public/og/`: the
 * social cards and the courses' 3D stills. They are committed with the code, so
 * development, staging and production show the same ones (owner,
 * 2026-12-05).
 *
 * The cards are authored as real app components (same fonts, same colours,
 * sign crops off the Pelican chart, the real GLB models, the board's own 3D
 * table), so this script points headless Chrome at each one and takes a
 * picture. Every one is taken at twice its size and shrunk with sharp, so
 * text and edges come out sharp:
 *
 *   board-3d   public/og/board-3d.webp (1200×630) and board-3d-2400.webp
 *              (2400×1260): the board's picture in the app, and the art of
 *              the board's card. Taken first, since that card shows it.
 *   signs-3d   public/og/signs-3d.webp and signs-3d-2400.webp: the signs
 *              course's picture, the 3D models on the roadside.
 *   theory-3d  public/og/theory-3d.webp and theory-3d-2400.webp: the theory
 *              course's picture, a lesson's own 3D street scene, taken from
 *              the lesson itself (signed in as a demo learner, on the real
 *              GPU, as `npm run scenes:stills` does).
 *   the cards  public/og/<id>.jpg, 1200×630, the size every site wants,
 *              under WhatsApp's limit (it drops a preview picture over
 *              about 300 kB).
 *
 * Usage:
 *   npm run dev                    # terminal 1, the cards render from the app
 *   npm run build:og               # terminal 2, everything
 *   npm run build:og -- signs3d    # just one
 *   DEV_URL=http://localhost:5731 npm run build:og
 *
 * After a redraw, bump `OG_VERSION` in `app/lib/og-cards.ts` (and the `?v=`
 * in `app/lib/stills.ts` for a still): WhatsApp and Facebook keep a
 * link's picture by its address.
 *
 * Requires Google Chrome. `--enable-unsafe-swiftshader` is what lets the 3D
 * pictures render WebGL without a GPU; the flag only ever runs on a
 * developer's machine against localhost, never in production.
 */
import { mkdir, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import sharp from "sharp";
import { rgbaToThumbHash, thumbHashToRGBA } from "thumbhash";

import { runChrome } from "./lib/headless-chrome.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT_DIR = path.join(ROOT, "public", "og");
const DEV_URL = process.env.DEV_URL ?? "http://localhost:5730";

const WIDTH = 1200;
const HEIGHT = 630;
/** Pixels per CSS pixel of every capture: shrunk afterwards. */
const SCALE = 2;

/**
 * Keep in step with OG_CARDS in `app/lib/og-cards.ts`.
 *
 * `minBytes` is a blank-frame tripwire, on the raw capture. The 3D pictures
 * sometimes shoot before SwiftShader has painted, and the failure is
 * silent: a valid PNG with an empty scene. An empty one compresses far
 * smaller than a painted one, so a size floor catches it and we retry.
 */
const CARDS = [
  { id: "board-3d", settleMs: 25000, minBytes: 400_000, still: true },
  { id: "signs-3d", settleMs: 20000, minBytes: 400_000, still: true },
  {
    id: "theory-3d",
    minBytes: 400_000,
    still: true,
    // The crossing: a taxi coming up to it, people at the kerb.
    scene: {
      lesson: "/theory/reading-the-road/crossings-and-kerbs",
      block: "child",
    },
  },
  // Three 3D sign models through SwiftShader, like signs3d.
  { id: "default", settleMs: 20000, minBytes: 150_000 },
  { id: "board", settleMs: 4000, minBytes: 400_000 },
  { id: "pelican", settleMs: 4000, minBytes: 80_000 },
  // WebGL through SwiftShader plus three GLB loads: this one needs room.
  { id: "signs3d", settleMs: 20000, minBytes: 120_000 },
  { id: "road-signs", settleMs: 4000, minBytes: 120_000 },
];

/** JPEG for the cards: mozjpeg, and full colour so red text stays crisp. */
const CARD_JPEG = { quality: 86, mozjpeg: true, chromaSubsampling: "4:4:4" };
/** WhatsApp has been known to drop a preview picture over about this. */
const CARD_MAX_BYTES = 300_000;

/** How many times to re-shoot a capture that comes back under its floor. */
const MAX_ATTEMPTS = 4;

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].filter(Boolean);

async function findChrome() {
  for (const candidate of CHROME_CANDIDATES) {
    try {
      await stat(candidate);
      return candidate;
    } catch {
      // try the next one
    }
  }
  throw new Error(
    `No Chrome found. Set CHROME_PATH to your browser binary. Looked in:\n  ${CHROME_CANDIDATES.join("\n  ")}`,
  );
}

async function assertDevServer() {
  try {
    const res = await fetch(`${DEV_URL}/tools/og`, { redirect: "follow" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
  } catch (err) {
    throw new Error(
      `Can't reach ${DEV_URL}/tools/og (${err.message}). Start the app first:\n  npm run dev`,
    );
  }
}

async function capture(chrome, card, out, attempt) {
  const url = `${DEV_URL}/tools/og?card=${encodeURIComponent(card.id)}`;
  await runChrome(
    chrome,
    [
      "--headless=new",
      "--enable-unsafe-swiftshader",
      "--hide-scrollbars",
      // Cards are designed in the light theme. Without this they follow whatever
      // the machine is set to, and a dark-mode capture inverts every card.
      "--blink-settings=preferredColorScheme=1",
      // Without these the shot can land before WebGL has composited, which
      // shows up as an empty white tile on the 3D card.
      "--run-all-compositor-stages-before-draw",
      "--disable-new-content-rendering-timeout",
      `--force-device-scale-factor=${SCALE}`,
      `--window-size=${WIDTH},${HEIGHT}`,
      // Lets the page's own timers, fonts and model loads finish before the
      // shot without us guessing at a wall-clock sleep. Each retry waits
      // longer: the failure is "not painted yet".
      `--virtual-time-budget=${card.settleMs * attempt}`,
      `--screenshot=${out}`,
      url,
    ],
    { maxBuffer: 1024 * 1024 * 16 },
  );
  return (await stat(out)).size;
}

/** The stills, by their id here: the name of their files and blur. */
const STILLS = {
  "board-3d": "BOARD_STILL",
  "signs-3d": "SIGNS_STILL",
  "theory-3d": "THEORY_STILL",
};

/**
 * A lesson's 3D scene, photographed in the lesson (`card.scene`): the
 * scenes play in the lesson player only, behind the sign-in wall, and want
 * the real GPU. The block's frame is 720 CSS pixels wide; at 3.4 pixels each
 * it comes out wider than 2400. Its rounded corners are trimmed off.
 */
async function captureScene(card, out) {
  const { chromium } = await import("playwright");
  const browser = await chromium.launch({
    args: ["--use-angle=metal", "--ignore-gpu-blocklist", "--enable-gpu"],
  });
  try {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 900 },
      deviceScaleFactor: 3.4,
    });
    const page = await context.newPage();
    await page.goto(`${DEV_URL}/sign-in`, { waitUntil: "domcontentloaded" });
    await page.getByLabel("Email").fill(SCENES_AS);
    await page.getByLabel("Password", { exact: true }).fill(DEMO_PASSWORD);
    await page
      .getByRole("button", { name: /^Sign in$/ })
      .last()
      .click();
    await page.waitForURL((url) => !url.pathname.startsWith("/sign-in"), {
      timeout: 60_000,
    });
    await page.goto(
      `${DEV_URL}${card.scene.lesson}?preview=1&still=start&tier=high&promos=off`,
      { waitUntil: "domcontentloaded", timeout: 120_000 },
    );
    const key = `[data-still-key="${card.scene.lesson}#${card.scene.block}"]`;
    // Every block mounts as the page settles: go down it once.
    await page.waitForSelector("[data-still-key]", { timeout: 120_000 });
    for (let y = 0; y < 30; y += 1) {
      const more = await page.evaluate(() => {
        window.scrollBy(0, window.innerHeight);
        return window.scrollY + window.innerHeight < document.body.scrollHeight;
      });
      await page.waitForTimeout(250);
      if (!more) break;
    }
    const frame = page.locator(key).first();
    await frame.scrollIntoViewIfNeeded({ timeout: 30_000 });
    await page.waitForSelector(`${key}[data-still-ready]`, {
      timeout: 120_000,
    });
    await page.waitForTimeout(800);
    const shot = await frame.screenshot({ type: "png" });
    const { width, height } = await sharp(shot).metadata();
    // In from the rounded corners, then cut to the stills' 1200×630 shape.
    const inset = Math.round(width * 0.02);
    await sharp(shot)
      .extract({
        left: inset,
        top: inset,
        width: width - inset * 2,
        height: height - inset * 2,
      })
      // From the top: the scene's foot is pavement and a half-cut rider.
      .resize({ width: 2400, height: 1260, fit: "cover", position: "north" })
      .png()
      .toFile(out);
  } finally {
    await browser.close();
  }
  return (await stat(out)).size;
}

/** The demo learner the scenes are watched as (`scripts/lib/signed-in.ts`). */
const SCENES_AS = process.env.SCENES_AS ?? "dan@learner.test";
const DEMO_PASSWORD = "driverush-local-1";

/** A still, at both sizes the app offers. */
async function saveStill(id, raw) {
  const files = [
    { name: `${id}-2400.webp`, width: 2400, quality: 84 },
    { name: `${id}.webp`, width: 1200, quality: 82 },
  ];
  const sizes = [];
  for (const file of files) {
    const out = path.join(OUT_DIR, file.name);
    await sharp(raw)
      .resize({ width: file.width, kernel: "lanczos3" })
      .webp({ quality: file.quality, effort: 6, smartSubsample: true })
      .toFile(out);
    sizes.push(`${file.name} ${kB((await stat(out)).size)}`);
  }
  return sizes.join(", ");
}

/**
 * The stills' blurs, for while they load (`app/lib/stills.gen.ts`): a
 * ThumbHash each, and that hash drawn as a tiny PNG at build time, so the
 * page shows it from its first, server-drawn paint with no script or canvas
 * on the phone. ThumbHash, not BlurHash: BlurHash turned the board's dark
 * tarmac purple; ThumbHash keeps the colours and the picture's shape.
 * Written after every capture, never during one: a file changing under the
 * dev server reloads the page being photographed.
 */
const BLUR_FILE = path.join(ROOT, "app", "lib", "stills.gen.ts");

async function blurOf(id) {
  const still = path.join(OUT_DIR, `${id}.webp`);
  // ThumbHash takes at most 100 pixels a side.
  const { data, info } = await sharp(still)
    .resize(100, Math.round((100 * HEIGHT) / WIDTH), { fit: "fill" })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const hash = rgbaToThumbHash(info.width, info.height, data);
  const { w, h, rgba } = thumbHashToRGBA(hash);
  // Drawn small: the browser's own smoothing does the rest when stretched.
  const png = await sharp(Buffer.from(rgba), {
    raw: { width: w, height: h, channels: 4 },
  })
    .removeAlpha()
    .resize(16, 9, { kernel: "cubic" })
    .png({ compressionLevel: 9 })
    .toBuffer();
  return {
    hash: Buffer.from(hash).toString("base64"),
    dataUrl: `data:image/png;base64,${png.toString("base64")}`,
    bytes: png.length,
  };
}

async function writeBlur() {
  let text =
    "// Written by `npm run build:og` from the stills in public/og/. Do not edit.\n";
  const said = [];
  for (const [id, name] of Object.entries(STILLS)) {
    const blur = await blurOf(id);
    text +=
      `\n/** public/og/${id}.webp's ThumbHash, base64. */\n` +
      `export const ${name}_THUMBHASH = ${JSON.stringify(blur.hash)};\n\n` +
      `/** That hash drawn as a 16×9 PNG: the still's placeholder. */\n` +
      `export const ${name}_BLUR =\n  ${JSON.stringify(blur.dataUrl)};\n`;
    said.push(`${id} ${blur.bytes} B`);
  }
  await writeFile(BLUR_FILE, text);
  return said.join(", ");
}

/** A social card, shrunk to 1200×630. */
async function saveCard(card, raw) {
  const out = path.join(OUT_DIR, `${card.id}.jpg`);
  await sharp(raw)
    .resize({ width: WIDTH, height: HEIGHT, kernel: "lanczos3" })
    .flatten({ background: "#ffffff" })
    .jpeg(CARD_JPEG)
    .toFile(out);
  const { size } = await stat(out);
  if (size > CARD_MAX_BYTES) {
    throw new Error(
      `${card.id}.jpg is ${kB(size)}, over WhatsApp's ${kB(CARD_MAX_BYTES)}: simplify the card.`,
    );
  }
  return `${card.id}.jpg ${kB(size)}`;
}

const kB = (bytes) => `${(bytes / 1024).toFixed(0)} kB`;

async function main() {
  // `--blur`: only redo the still's blur, from the file there is.
  if (process.argv.includes("--blur")) {
    console.log(`  blur  →  ${await writeBlur()}`);
    return;
  }
  const only = process.argv.slice(2).filter((a) => !a.startsWith("-"));
  const wanted = only.length ? CARDS.filter((c) => only.includes(c.id)) : CARDS;

  if (only.length && wanted.length !== only.length) {
    const known = CARDS.map((c) => c.id).join(", ");
    throw new Error(`Unknown card. Known cards: ${known}`);
  }

  const chrome = await findChrome();
  await assertDevServer();
  await mkdir(OUT_DIR, { recursive: true });

  const failed = [];

  for (const card of wanted) {
    process.stdout.write(`  ${card.id.padEnd(12)} `);
    const raw = path.join(os.tmpdir(), `dr-og-${card.id}-${process.pid}.png`);
    let size = 0;
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
      size = card.scene
        ? await captureScene(card, raw)
        : await capture(chrome, card, raw, attempt);
      if (size >= card.minBytes) break;
      process.stdout.write(`(blank, retry ${attempt}) `);
    }
    if (size < card.minBytes) {
      failed.push(card.id);
      console.log("blank");
      continue;
    }
    const saved = card.still
      ? await saveStill(card.id, raw)
      : await saveCard(card, raw);
    await rm(raw);
    console.log(`→  public/og/: ${saved}`);
  }

  if (failed.length) {
    throw new Error(
      `Rendered blank after ${MAX_ATTEMPTS} attempts: ${failed.join(", ")}.\n` +
        `Check the card at ${DEV_URL}/tools/og?card=${failed[0]} in a real browser.`,
    );
  }

  if (wanted.some((c) => c.still)) {
    console.log(`  blur         →  ${await writeBlur()}`);
  }
  console.log(`\n${wanted.length} picture(s) captured.`);
}

main().catch((err) => {
  console.error(`\n${err.message}\n`);
  process.exit(1);
});
