/**
 * `npm run scenes:stills`: the opening still of every 3D scene block that is
 * not a street scene (junctions, crossings, lights, labs, mirrors,
 * headlights, hotspots), for a phone that cannot draw 3D. With the dev
 * server running (`DEV_URL`, default http://localhost:5730, `VITE_THEORY=on`)
 * it opens each lesson that has one as a preview held at the scene's first
 * moment (`?preview=1&still=start`), photographs every scene once it is
 * shown, and writes
 *
 *   public/assets/lesson/posters/blocks/<hash>.webp   one still a block
 *   app/lib/lesson/world/block-stills.gen.ts          page#block to file
 *
 * Street scenes have their own stills and films (`npm run scenes:posters`).
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { chromium } from "@playwright/test";

import { THEORY_COURSE } from "../app/content/theory/course";

const DEV_URL = process.env.DEV_URL ?? "http://localhost:5730";
const root = join(import.meta.dirname, "..");
const out = join(root, "public/assets/lesson/posters/blocks");
const gen = join(root, "app/lib/lesson/world/block-stills.gen.ts");
const TAGS =
  /<(JunctionScene|CrossingScene|OvertakeScene|DeadLights|TrafficLights|StoppingDistanceLab|FollowingGapLab|TriangleLab|MirrorView|HeadlightReach|Hotspot)\b/;

function toWebp(png: Buffer): Buffer {
  const scratch = mkdtempSync(join(tmpdir(), "still-"));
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

const pages = THEORY_COURSE.chapters.flatMap((chapter) =>
  chapter.lessons
    .filter((lesson) =>
      TAGS.test(
        readFileSync(join(root, "app/content/theory", lesson.file), "utf8"),
      ),
    )
    .map((lesson) => `/theory/${chapter.id}/${lesson.id}`),
);

mkdirSync(out, { recursive: true });
for (const f of readdirSync(out)) rmSync(join(out, f));
const stills: Record<string, string> = {};
const browser = await chromium.launch({
  // The real GPU: the software renderer never gets the realistic scenes
  // ready (on a Mac, Metal; elsewhere set SCENE_GL=swiftshader and wait).
  args:
    process.env.SCENE_GL === "swiftshader"
      ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
      : ["--use-angle=metal", "--ignore-gpu-blocklist", "--enable-gpu"],
});
try {
  for (const path of pages) {
    const page = await browser.newPage({
      viewport: { width: 960, height: 900 },
    });
    await page.goto(
      `${DEV_URL}${path}?preview=1&still=start&tier=high&promos=off`,
      {
        waitUntil: "domcontentloaded",
        timeout: 120_000,
      },
    );
    // One scene at a time: brought into view, waited for, photographed.
    await page.waitForSelector("[data-still-key]", { timeout: 120_000 });
    const keys = await page.$$eval("[data-still-key]", (els) =>
      els.map((el) => el.getAttribute("data-still-key") ?? ""),
    );
    let taken = 0;
    for (const key of keys) {
      // A block can redraw while the page settles: find it afresh, and a
      // scene that will not come up is reported, never the end of the run.
      try {
        const frame = page.locator(`[data-still-key="${key}"]`).first();
        await frame.scrollIntoViewIfNeeded({ timeout: 30_000 });
        await page.waitForSelector(
          `[data-still-key="${key}"][data-still-ready]`,
          { timeout: 120_000 },
        );
        await page.waitForTimeout(600);
        const webp = toWebp(await frame.screenshot({ type: "png" }));
        const hash = createHash("sha256").update(webp).digest("hex");
        const file = `${hash.slice(0, 12)}.webp`;
        writeFileSync(join(out, file), webp);
        stills[key] = `/assets/lesson/posters/blocks/${file}`;
        taken += 1;
      } catch (error) {
        console.warn(
          `${path}: ${key} did not come up (${String(error).split("\n")[0]})`,
        );
      }
    }
    console.log(`${path}: ${taken} of ${keys.length} stills`);
    await page.close();
  }
} finally {
  await browser.close();
}
const sorted = Object.fromEntries(
  Object.entries(stills).sort(([a], [b]) => (a < b ? -1 : 1)),
);
writeFileSync(
  gen,
  `// Written by \`npm run scenes:stills\`. Do not edit.\n\n/** A scene block's opening still, by page path and block id. */\nexport const BLOCK_STILLS: Readonly<Record<string, string>> = ${JSON.stringify(sorted, null, 2)};\n`,
);
