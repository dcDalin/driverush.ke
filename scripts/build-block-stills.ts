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
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
try {
  for (const path of pages) {
    const page = await browser.newPage({
      viewport: { width: 960, height: 900 },
    });
    await page.goto(`${DEV_URL}${path}?preview=1&still=start&tier=high`, {
      waitUntil: "domcontentloaded",
      timeout: 120_000,
    });
    // Every scene on the page shown (or the wait given up after 3 min).
    await page
      .waitForFunction(
        () => {
          const all = document.querySelectorAll("[data-still-key]");
          const ready = document.querySelectorAll("[data-still-ready]");
          return all.length > 0 && all.length === ready.length;
        },
        undefined,
        { timeout: 180_000 },
      )
      .catch(() => console.warn(`${path}: not every scene came up`));
    await page.waitForTimeout(800);
    const frames = await page.$$("[data-still-key][data-still-ready]");
    for (const frame of frames) {
      const key = await frame.getAttribute("data-still-key");
      if (!key) continue;
      await frame.scrollIntoViewIfNeeded();
      const webp = toWebp(await frame.screenshot({ type: "png" }));
      const hash = createHash("sha256").update(webp).digest("hex");
      const file = `${hash.slice(0, 12)}.webp`;
      writeFileSync(join(out, file), webp);
      stills[key] = `/assets/lesson/posters/blocks/${file}`;
    }
    console.log(`${path}: ${frames.length} stills`);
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
