/**
 * `npm run scenes:posters`: the still pictures and films a phone that
 * cannot draw 3D sees instead of a street scene. With the dev server
 * running (`DEV_URL`, default http://localhost:5730), it opens
 * `/tools/world?shot=1` in Playwright's Chromium for every street scene and
 *
 *   - photographs its moments: `start`, `freeze` (where a prediction
 *     holds), `end` and `end-<outcome>`;
 *   - films the clip a learner taps on (`tap`), for a scene with a hazard;
 *
 * then writes them to `public/assets/lesson/posters/` (named by content)
 * and lists them in `app/lib/lesson/world/posters.gen.ts`.
 *
 *   npm run scenes:posters                  every scene
 *   npm run scenes:posters -- door-side     only these
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { chromium, type Page } from "@playwright/test";

import { STREET_SCENES } from "../app/lib/lesson/street/scenes";
import {
  predictScene,
  type StreetScene,
} from "../app/lib/lesson/street/street";
import { POSTERS } from "../app/lib/lesson/world/posters.gen";

const DEV_URL = process.env.DEV_URL ?? "http://localhost:5730";
const root = join(import.meta.dirname, "..");
const out = join(root, "public/assets/lesson/posters");
const gen = join(root, "app/lib/lesson/world/posters.gen.ts");
const SIZE = { width: 960, height: 540 };

const hashOf = (b: Buffer) =>
  createHash("sha256").update(b).digest("hex").slice(0, 10);

function write(name: string, ext: string, buf: Buffer) {
  const file = `${name}.${hashOf(buf)}.${ext}`;
  writeFileSync(join(out, file), buf);
  return `/assets/lesson/posters/${file}`;
}

/** A PNG screenshot to WebP (cwebp). */
function toWebp(png: Buffer): Buffer {
  const scratch = mkdtempSync(join(tmpdir(), "poster-"));
  try {
    writeFileSync(join(scratch, "in.png"), png);
    execFileSync(
      "cwebp",
      ["-q", "78", join(scratch, "in.png"), "-o", join(scratch, "out.webp")],
      { stdio: "ignore" },
    );
    return readFileSync(join(scratch, "out.webp"));
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

async function shown(page: Page, url: string) {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForFunction(
    () => (window as Window & { worldReady?: boolean }).worldReady === true,
    undefined,
    { timeout: 180_000 },
  );
  // The fade-in, and a frame or two.
  await page.waitForTimeout(700);
}

async function main() {
  const only = process.argv.slice(2);
  const scenes = Object.entries(
    STREET_SCENES as Record<string, StreetScene>,
  ).filter(([name]) => !only.length || only.includes(name));
  mkdirSync(out, { recursive: true });
  const kept: Record<string, Record<string, string>> = only.length
    ? structuredClone(POSTERS as Record<string, Record<string, string>>)
    : {};
  if (!only.length) {
    // Its own files only: the block stills live in a folder beside them.
    for (const f of readdirSync(out, { withFileTypes: true })) {
      if (f.isFile()) rmSync(join(out, f.name));
    }
  }
  const browser = await chromium.launch({
    // The real GPU: the software renderer never gets the realistic scenes
    // ready (on a Mac, Metal; elsewhere set SCENE_GL=swiftshader and wait).
    args:
      process.env.SCENE_GL === "swiftshader"
        ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
        : ["--use-angle=metal", "--ignore-gpu-blocklist", "--enable-gpu"],
  });
  const videos = mkdtempSync(join(tmpdir(), "poster-films-"));
  try {
    for (const [name, scene] of scenes) {
      const shots: Record<string, string> = {};
      const page = await browser.newPage({ viewport: SIZE });
      const base = `${DEV_URL}/tools/world?shot=1&tier=high&promos=off&scene=${name}`;
      const snap = async (moment: string, query: string) => {
        await shown(page, `${base}&${query}`);
        const png = await page.screenshot({ type: "png" });
        shots[moment] = write(`${name}.${moment}`, "webp", toWebp(png));
      };
      await snap("start", "run=story&t=0");
      if (scene.freeze !== undefined) {
        // The led-in run holds at its own freeze: the story's, plus its lead.
        const led = predictScene(name, scene);
        await snap("freeze", `run=led&t=${led.scene.freeze ?? 0}`);
      }
      await snap("end", "run=story&t=end");
      for (const outcome of Object.keys(scene.outcomes ?? {})) {
        await snap(`end-${outcome}`, `run=${outcome}&t=end`);
      }
      await page.close();
      if (scene.hazard) {
        // The tap clip as a film: recorded from the moment it is shown.
        const context = await browser.newContext({
          viewport: SIZE,
          recordVideo: { dir: videos, size: SIZE },
        });
        const filmPage = await context.newPage();
        const opened = Date.now();
        await shown(filmPage, `${base}&run=tap`);
        // The film starts where the clip does: the loading is cut off.
        const lead = (Date.now() - opened - 700) / 1000;
        await filmPage.waitForTimeout(9000);
        const video = filmPage.video();
        await context.close();
        const path = await video?.path();
        if (path && existsSync(path)) {
          const cut = join(videos, `${name}-cut.mp4`);
          execFileSync(
            "ffmpeg",
            [
              "-y",
              "-ss",
              String(Math.max(0, lead)),
              "-i",
              path,
              "-an",
              "-c:v",
              "libx264",
              "-pix_fmt",
              "yuv420p",
              "-crf",
              "30",
              "-preset",
              "slow",
              "-movflags",
              "+faststart",
              cut,
            ],
            { stdio: "ignore" },
          );
          shots.tap = write(`${name}.tap`, "mp4", readFileSync(cut));
        }
      }
      kept[name] = shots;
      console.log(`${name}: ${Object.keys(shots).join(", ")}`);
    }
  } finally {
    await browser.close();
    rmSync(videos, { recursive: true, force: true });
  }
  const sorted = Object.fromEntries(
    Object.entries(kept).sort(([a], [b]) => (a < b ? -1 : 1)),
  );
  writeFileSync(
    gen,
    `// Written by \`npm run scenes:posters\`. Do not edit.\n\nexport const POSTERS: Readonly<Record<string, Readonly<Record<string, string>>>> = ${JSON.stringify(sorted, null, 2)};\n`,
  );
  // As Prettier would write it, so `npm run check` stays clean.
  execFileSync("npx", ["prettier", "--write", gen], { stdio: "ignore" });
}

await main();
